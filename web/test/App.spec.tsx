import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { setupZMKMocks } from "@cormoran/zmk-studio-react-hook/testing";
import App, { StepEditor } from "../src/App";
import type { RuntimeMacroStep } from "../src/macroCodec";

// Mock the ZMK client
jest.mock("@zmkfirmware/zmk-studio-ts-client", () => ({
  create_rpc_connection: jest.fn(),
  call_rpc: jest.fn(),
}));

jest.mock("@zmkfirmware/zmk-studio-ts-client/transport/serial", () => ({
  connect: jest.fn(),
}));

function KeySequenceEditorHarness() {
  const [step, setStep] = useState<RuntimeMacroStep>({
    action: "keySequence",
    packedKeys: [],
  });

  return (
    <StepEditor step={step} onChange={setStep} onRemove={() => undefined} />
  );
}

describe("App Component", () => {
  describe("Basic Rendering", () => {
    it("should render the application header", () => {
      render(<App />);

      expect(screen.getByText(/Runtime Macro/i)).toBeInTheDocument();
      expect(
        screen.getByText(/runtime-configurable ZMK macros/i)
      ).toBeInTheDocument();
    });

    it("should render connection button when disconnected", () => {
      render(<App />);

      expect(screen.getByText(/Connect Serial/i)).toBeInTheDocument();
    });
  });

  describe("Key Sequence editor", () => {
    it("keeps invalid and incomplete input editable without unmounting", async () => {
      const user = userEvent.setup();
      render(<KeySequenceEditorHarness />);

      const input = screen.getByPlaceholderText("04 05 06 (hex)");
      await user.type(input, "0");

      expect(screen.getByPlaceholderText("04 05 06 (hex)")).toHaveValue("0");
      expect(screen.getByPlaceholderText("04 05 06 (hex)")).toHaveAttribute(
        "aria-invalid",
        "true"
      );
      expect(screen.getByText("Unsupported HID usage")).toBeInTheDocument();

      await user.clear(screen.getByPlaceholderText("04 05 06 (hex)"));
      await user.type(screen.getByPlaceholderText("04 05 06 (hex)"), "HELLOW");

      expect(
        screen.getByPlaceholderText("04 05 06 (hex)")
      ).toHaveValue("HELLOW");
      expect(screen.getByText("Invalid packed key byte")).toBeInTheDocument();
    });

    it("accepts valid packed key bytes after invalid input", async () => {
      const user = userEvent.setup();
      render(<KeySequenceEditorHarness />);

      const input = screen.getByPlaceholderText("04 05 06 (hex)");
      await user.type(input, "HELLOW");
      await user.clear(screen.getByPlaceholderText("04 05 06 (hex)"));
      await user.type(
        screen.getByPlaceholderText("04 05 06 (hex)"),
        "04 05 06"
      );

      await waitFor(() => {
        expect(
          screen.getByPlaceholderText("04 05 06 (hex)")
        ).toHaveValue("04 05 06");
      });
      expect(screen.getByPlaceholderText("04 05 06 (hex)")).toHaveAttribute(
        "aria-invalid",
        "false"
      );
      expect(
        screen.queryByText("Invalid packed key byte")
      ).not.toBeInTheDocument();
    });
  });

  describe("Connection Flow", () => {
    let mocks: ReturnType<typeof setupZMKMocks>;

    beforeEach(() => {
      mocks = setupZMKMocks();
    });

    it("should connect to device when connect button is clicked", async () => {
      mocks.mockSuccessfulConnection({
        deviceName: "Test Keyboard",
        subsystems: ["cormoran__runtime_macro"],
      });

      const { connect: serial_connect } =
        await import("@zmkfirmware/zmk-studio-ts-client/transport/serial");
      (serial_connect as jest.Mock).mockResolvedValue(mocks.mockTransport);

      render(<App />);

      expect(screen.getByText(/Connect Serial/i)).toBeInTheDocument();

      const user = userEvent.setup();
      const connectButton = screen.getByText(/Connect Serial/i);
      await user.click(connectButton);

      await waitFor(() => {
        expect(screen.getByText(/Test Keyboard/i)).toBeInTheDocument();
      });

      expect(screen.getByText(/Disconnect/i)).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: "Macros" })
      ).toBeInTheDocument();
    });
  });
});
