import { act, render, screen, fireEvent } from "@testing-library/react";
import CloudCredentialModal from "../CloudCredentialModal";

const baseProps = {
  isOpen: true,
  provider: "aws",
  onClose: () => {},
  onSave: () => {},
};

describe("CloudCredentialModal", () => {
  it("rejects a non-12-digit account ID when creating a new credential", () => {
    render(<CloudCredentialModal {...baseProps} />);
    // Adding opens the guided connect; the key form is one click away.
    fireEvent.click(
      screen.getByRole("button", { name: "I already have an access key" }),
    );

    fireEvent.change(screen.getByPlaceholderText("e.g. Production account"), {
      target: { value: "New Credential" },
    });
    fireEvent.change(screen.getByPlaceholderText("123456789012"), {
      target: { value: "12345" },
    });
    fireEvent.change(screen.getByPlaceholderText("AKIAIOSFODNN7EXAMPLE"), {
      target: { value: "AKIAIOSFODNN7EXAMPLE" },
    });
    fireEvent.change(
      screen.getByPlaceholderText("wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"),
      {
        target: { value: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY" },
      },
    );

    fireEvent.click(screen.getByRole("button", { name: /Add credentials/i }));

    expect(
      screen.getByText("Enter the 12-digit account ID."),
    ).toBeInTheDocument();
  });

  it("accepts a 12-digit account ID when creating a new credential", () => {
    const onSave = vi.fn();
    render(<CloudCredentialModal {...baseProps} onSave={onSave} />);
    // Adding opens the guided connect; the key form is one click away.
    fireEvent.click(
      screen.getByRole("button", { name: "I already have an access key" }),
    );

    fireEvent.change(screen.getByPlaceholderText("e.g. Production account"), {
      target: { value: "New Credential" },
    });
    fireEvent.change(screen.getByPlaceholderText("123456789012"), {
      target: { value: "123456789012" },
    });
    fireEvent.change(screen.getByPlaceholderText("AKIAIOSFODNN7EXAMPLE"), {
      target: { value: "AKIAIOSFODNN7EXAMPLE" },
    });
    fireEvent.change(
      screen.getByPlaceholderText("wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"),
      {
        target: { value: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY" },
      },
    );

    fireEvent.click(screen.getByRole("button", { name: /Add credentials/i }));

    expect(
      screen.queryByText("Enter the 12-digit account ID."),
    ).not.toBeInTheDocument();
    expect(onSave).toHaveBeenCalled();
  });

  it("allows editing an existing credential with an unchanged legacy non-12-digit identifier", () => {
    const onSave = vi.fn();
    const credential = {
      id: "cred-legacy",
      name: "Legacy Credential",
      provider: "aws",
      identifier: "AKIA****MOCK",
      isDefault: false,
    };

    render(
      <CloudCredentialModal
        {...baseProps}
        credential={credential}
        onSave={onSave}
      />,
    );

    fireEvent.change(screen.getByPlaceholderText("e.g. Production account"), {
      target: { value: "Updated Legacy Credential" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Save changes/i }));

    expect(
      screen.queryByText("Enter the 12-digit account ID."),
    ).not.toBeInTheDocument();
    expect(onSave).toHaveBeenCalled();
  });

  it("rejects a changed invalid account ID when editing an existing credential", () => {
    const credential = {
      id: "cred-001",
      name: "aws-sandbox",
      provider: "aws",
      identifier: "123456789012",
      isDefault: false,
    };

    render(<CloudCredentialModal {...baseProps} credential={credential} />);

    fireEvent.change(screen.getByPlaceholderText("123456789012"), {
      target: { value: "12345" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Save changes/i }));

    expect(
      screen.getByText("Enter the 12-digit account ID."),
    ).toBeInTheDocument();
  });

  it("says what to enter in place of the help line on an empty submit", () => {
    render(<CloudCredentialModal {...baseProps} />);
    // Adding opens the guided connect; the key form is one click away.
    fireEvent.click(
      screen.getByRole("button", { name: "I already have an access key" }),
    );

    fireEvent.click(screen.getByRole("button", { name: /Add credentials/i }));

    expect(screen.getByLabelText("Name")).toHaveAccessibleDescription(
      "Enter a name.",
    );
    const accountId = screen.getByLabelText("AWS account ID");
    expect(accountId).toHaveAttribute("aria-invalid", "true");
    expect(accountId).toHaveAccessibleDescription(
      "Enter the 12-digit account ID.",
    );
    expect(
      screen.queryByText("The 12-digit ID of your AWS account."),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Access key ID")).toHaveAccessibleDescription(
      "Enter the access key ID.",
    );
    expect(
      screen.getByLabelText("Secret access key"),
    ).toHaveAccessibleDescription("Enter the secret access key.");
    // Border and message mark the field; the label keeps its colour.
    expect(
      screen.getByText("AWS account ID").closest('[data-slot="field"]'),
    ).not.toHaveAttribute("data-invalid");
  });

  it("closes on Escape through onClose", () => {
    const onClose = vi.fn();
    render(<CloudCredentialModal {...baseProps} onClose={onClose} />);

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("cannot be closed while saving", async () => {
    let finish;
    const onSave = vi.fn(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const onClose = vi.fn();
    render(
      <CloudCredentialModal
        {...baseProps}
        credential={{
          id: "cred-001",
          name: "aws-sandbox",
          provider: "aws",
          identifier: "123456789012",
          isDefault: false,
        }}
        onSave={onSave}
        onClose={onClose}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Save changes/i }));
    expect(onSave).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    await act(async () => finish());
    expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
  });

  it("opens the guided connect when adding, with the key form one click away", () => {
    render(<CloudCredentialModal {...baseProps} />);

    expect(
      screen.getByRole("heading", { name: "Connect your AWS account" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Open AWS CloudShell/ }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "I already have an access key" }),
    );

    expect(
      screen.getByRole("heading", { name: "Add AWS credentials" }),
    ).toBeInTheDocument();
    // The button that was used is gone; focus goes on from the first field.
    expect(screen.getByLabelText("Name")).toHaveFocus();
  });

  it("starts at the guided connect again when reopened", () => {
    const { rerender } = render(<CloudCredentialModal {...baseProps} />);
    fireEvent.click(
      screen.getByRole("button", { name: "I already have an access key" }),
    );

    rerender(<CloudCredentialModal {...baseProps} isOpen={false} />);
    rerender(<CloudCredentialModal {...baseProps} />);

    expect(
      screen.getByRole("heading", { name: "Connect your AWS account" }),
    ).toBeInTheDocument();
  });

  // Adding is a modal dialog like editing: the setup guide behind it stays
  // mounted (its points keep ticking) but is hidden and inert.
  it("hides the page outside while adding, like editing", () => {
    render(
      <>
        <aside aria-label="Get started" />
        <CloudCredentialModal {...baseProps} />
      </>,
    );

    expect(
      screen.queryByRole("complementary", { name: "Get started" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("complementary", { name: "Get started", hidden: true }),
    ).toBeInTheDocument();
  });

  // As on main, only Escape, the X and Cancel close it: a click outside,
  // coming back from the CloudShell tab, keeps the pasted line.
  it.each([
    ["adding", {}],
    [
      "editing",
      {
        credential: {
          id: "cred-001",
          name: "aws-sandbox",
          provider: "aws",
          identifier: "123456789012",
          isDefault: false,
        },
      },
    ],
  ])("stays open on a click outside while %s", async (_, props) => {
    const onClose = vi.fn();
    render(
      <CloudCredentialModal {...baseProps} {...props} onClose={onClose} />,
    );
    // Radix listens for outside clicks from the next tick on.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));

    const overlay = document.querySelector('[data-slot="dialog-overlay"]');
    fireEvent.pointerDown(overlay);
    fireEvent.click(overlay);

    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});
