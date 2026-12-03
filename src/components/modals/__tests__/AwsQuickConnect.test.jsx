import { render, screen, fireEvent } from "@testing-library/react";
import AwsQuickConnect from "../AwsQuickConnect";

const PRINTED =
  "openprime:123456789012:AKIAIOSFODNN7EXAMPLE:wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY";

const pasteLine = (text) =>
  fireEvent.change(screen.getByLabelText(/Paste the line it prints/), {
    target: { value: text },
  });

describe("AwsQuickConnect", () => {
  it("keeps Connect disabled until the printed line is pasted", () => {
    render(<AwsQuickConnect onSave={vi.fn()} onUseKeys={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Connect" })).toBeDisabled();

    pasteLine("AKIAIOSFODNN7EXAMPLE");
    // An invalid field: the message is an alert and describes the field.
    const error = screen.getByRole("alert");
    expect(error).toHaveTextContent(/That is not the line the command prints/);
    const field = screen.getByLabelText(/Paste the line it prints/);
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(field).toHaveAccessibleDescription(error.textContent);
    expect(screen.getByRole("button", { name: "Connect" })).toBeDisabled();
  });

  it("saves the account and key from the pasted line", () => {
    const onSave = vi.fn();
    render(<AwsQuickConnect onSave={onSave} onUseKeys={vi.fn()} />);

    // Read out from a status region that is there from the start.
    const status = screen.getByRole("status");
    expect(status).toBeEmptyDOMElement();
    pasteLine(PRINTED);
    expect(status).toHaveTextContent("AWS account 123456789012 recognized");
    expect(
      screen.getByLabelText(/Paste the line it prints/),
    ).not.toHaveAttribute("aria-invalid");
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));

    expect(onSave).toHaveBeenCalledWith({
      provider: "aws",
      name: "AWS 123456789012",
      identifier: "123456789012",
      isDefault: true,
      credentials: {
        accessKey: "AKIAIOSFODNN7EXAMPLE",
        secretKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
      },
    });
  });

  it("offers the key form for people who already have a key", () => {
    const onUseKeys = vi.fn();
    render(<AwsQuickConnect onSave={vi.fn()} onUseKeys={onUseKeys} />);
    fireEvent.click(
      screen.getByRole("button", { name: "I already have an access key" }),
    );
    expect(onUseKeys).toHaveBeenCalled();
  });

  // The setup guide's spotlight points at these four controls.
  it("marks the controls the setup guide points at and confirms the copy", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    render(<AwsQuickConnect onSave={vi.fn()} onUseKeys={vi.fn()} />);

    expect(
      screen.getByRole("link", { name: /Open AWS CloudShell/ }),
    ).toHaveAttribute("data-guide", "aws-open-cloudshell");
    expect(screen.getByLabelText(/Paste the line it prints/)).toHaveAttribute(
      "data-guide",
      "aws-paste-line",
    );
    expect(screen.getByRole("button", { name: "Connect" })).toHaveAttribute(
      "data-guide",
      "aws-connect",
    );
    const copy = screen.getByRole("button", { name: "Copy command" });
    expect(copy).toHaveAttribute("data-guide", "aws-copy-command");

    fireEvent.click(copy);
    expect(
      await screen.findByRole("button", { name: "Copied" }),
    ).toHaveAttribute("data-guide", "aws-copy-command");
    expect(writeText).toHaveBeenCalledWith(
      expect.stringContaining("aws iam create-access-key"),
    );
  });

  it("opens CloudShell in a new tab", () => {
    render(<AwsQuickConnect onSave={vi.fn()} onUseKeys={vi.fn()} />);
    const link = screen.getByRole("link", { name: /Open AWS CloudShell/ });
    expect(link).toHaveAttribute(
      "href",
      "https://console.aws.amazon.com/cloudshell/home",
    );
    expect(link).toHaveAttribute("target", "_blank");
  });
});
