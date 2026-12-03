import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Eye, EyeOff } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Spinner } from "@/components/ui/spinner";
import AwsQuickConnect from "./AwsQuickConnect";

const ACCOUNT_ID_REGEX = /^\d{12}$/;

const CloudCredentialModal = ({
  credential,
  provider,
  onClose,
  onSave,
  isOpen,
}) => {
  const [formData, setFormData] = useState(() => ({
    name: credential?.name || "",
    identifier: credential?.identifier || "",
    accessKey: credential?.credentials?.accessKey || "",
    secretKey: credential?.credentials?.secretKey || "",
    isDefault: credential?.isDefault || false,
  }));
  const [showSecretKey, setShowSecretKey] = useState(false);
  // Adding opens the guided connect (OP-284); the key form stays one click
  // away and is what editing an existing credential uses.
  const [mode, setMode] = useState(credential ? "keys" : "quick");
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const nameRef = useRef(null);
  const focusKeyForm = useRef(false);

  useEffect(() => {
    if (isOpen) setMode(credential ? "keys" : "quick");
  }, [isOpen, credential]);

  // Switching to the key form removes the button that asked for it, so focus
  // goes on from the form's first field.
  useEffect(() => {
    if (mode !== "keys" || !focusKeyForm.current) return;
    focusKeyForm.current = false;
    nameRef.current?.focus();
  }, [mode]);

  const showKeyForm = () => {
    focusKeyForm.current = true;
    setMode("keys");
  };

  const originalIdentifier = credential?.identifier;
  const identifierChanged =
    formData.identifier.trim() !== (originalIdentifier || "").trim();
  const shouldValidateIdentifierFormat = !credential || identifierChanged;

  const validateForm = () => {
    const newErrors = {};

    if (!formData.name.trim()) {
      newErrors.name = "Enter a name.";
    }

    if (
      !formData.identifier.trim() ||
      (shouldValidateIdentifierFormat &&
        !ACCOUNT_ID_REGEX.test(formData.identifier.trim()))
    ) {
      newErrors.identifier = "Enter the 12-digit account ID.";
    }

    if (!credential && !formData.accessKey.trim()) {
      newErrors.accessKey = "Enter the access key ID.";
    }

    if (!credential && !formData.secretKey.trim()) {
      newErrors.secretKey = "Enter the secret access key.";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    const credentialData = {
      provider: provider,
      name: formData.name,
      identifier: formData.identifier,
      isDefault: formData.isDefault,
    };

    // Only send secrets when the user actually entered them. On edit, blank
    // fields mean "keep the stored credentials" (secrets are never sent to the
    // client), so we omit the credentials object entirely.
    if (formData.accessKey || formData.secretKey) {
      credentialData.credentials = {
        accessKey: formData.accessKey,
        secretKey: formData.secretKey,
      };
    }

    setSaving(true);
    try {
      await onSave(credentialData);
    } finally {
      setSaving(false);
    }
  };

  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  // Label, control and help or error of one text field, linked for screen
  // readers. The error takes the help line's place; the label keeps its
  // colour (border and message mark the field, like the wizard).
  const field = (key, label, input, help) => {
    const id = `credential-${key}`;
    const error = errors[key];
    const describedBy = error ? `${id}-error` : help ? `${id}-help` : undefined;
    return (
      <Field>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {input({
          id,
          value: formData[key],
          onChange: (e) => handleChange(key, e.target.value),
          "aria-invalid": error ? true : undefined,
          "aria-describedby": describedBy,
        })}
        {error ? (
          <FieldError id={`${id}-error`}>{error}</FieldError>
        ) : help ? (
          <FieldDescription id={`${id}-help`}>{help}</FieldDescription>
        ) : null}
      </Field>
    );
  };

  const keyPlaceholder = credential ? "Unchanged" : undefined;
  const quick = !credential && mode === "quick";
  // Adding is not modal: the setup guide's dock and spotlight work next to
  // this dialog (they point into the connect steps), so the page outside
  // stays in the accessibility tree and neither a click nor focus outside
  // closes it. The backdrop below blocks the page like the modal overlay; it
  // is mounted with the component, so it always sits under the dialog.
  // Editing keeps the modal dialog.
  const modal = Boolean(credential);

  return (
    <>
      {modal
        ? null
        : createPortal(
            <div
              aria-hidden
              hidden={!isOpen}
              className="fixed inset-0 z-50 animate-in bg-black/15 fade-in-0 dark:bg-black/60"
            />,
            document.body,
          )}
      <Dialog
        open={isOpen}
        modal={modal}
        onOpenChange={(open) => {
          if (!open && !saving) onClose();
        }}
      >
        <DialogContent
          size={quick ? "lg" : "md"}
          // The three connect steps are taller than a small phone: scroll
          // inside the dialog instead of cutting off Connect.
          className={quick ? "max-h-[calc(100dvh-2rem)] overflow-y-auto" : ""}
          onInteractOutside={modal ? undefined : (e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle>
              {credential
                ? `Edit ${credential.name}`
                : quick
                  ? "Connect your AWS account"
                  : "Add AWS credentials"}
            </DialogTitle>
            <DialogDescription>
              {quick
                ? "OpenPrime needs access to your AWS account to build things in it."
                : "OpenPrime uses these keys to create the Terraform state bucket in your account."}
            </DialogDescription>
          </DialogHeader>

          {quick ? (
            <AwsQuickConnect onSave={onSave} onUseKeys={showKeyForm} />
          ) : (
            <form onSubmit={handleSubmit} className="grid gap-4">
              <FieldGroup className="gap-4">
                {field("name", "Name", (props) => (
                  <Input
                    {...props}
                    ref={nameRef}
                    autoComplete="off"
                    placeholder="e.g. Production account"
                  />
                ))}
                {field(
                  "identifier",
                  "AWS account ID",
                  (props) => (
                    <Input
                      {...props}
                      inputMode="numeric"
                      autoComplete="off"
                      className="font-mono"
                      placeholder="123456789012"
                    />
                  ),
                  "The 12-digit ID of your AWS account.",
                )}
                {field("accessKey", "Access key ID", (props) => (
                  <Input
                    {...props}
                    autoComplete="off"
                    spellCheck={false}
                    className="font-mono"
                    placeholder={keyPlaceholder ?? "AKIAIOSFODNN7EXAMPLE"}
                  />
                ))}
                {field(
                  "secretKey",
                  "Secret access key",
                  (props) => (
                    <InputGroup>
                      <InputGroupInput
                        {...props}
                        type={showSecretKey ? "text" : "password"}
                        autoComplete="off"
                        spellCheck={false}
                        className="font-mono"
                        placeholder={
                          keyPlaceholder ??
                          "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"
                        }
                      />
                      <InputGroupAddon align="inline-end">
                        <InputGroupButton
                          size="icon-xs"
                          aria-label={
                            showSecretKey
                              ? "Hide secret access key"
                              : "Show secret access key"
                          }
                          aria-pressed={showSecretKey}
                          onClick={() => setShowSecretKey((v) => !v)}
                        >
                          {showSecretKey ? (
                            <EyeOff aria-hidden />
                          ) : (
                            <Eye aria-hidden />
                          )}
                        </InputGroupButton>
                      </InputGroupAddon>
                    </InputGroup>
                  ),
                  credential
                    ? "Leave both keys blank to keep the stored ones."
                    : undefined,
                )}
                <Field orientation="horizontal">
                  <Checkbox
                    id="credential-default"
                    checked={formData.isDefault}
                    onCheckedChange={(checked) =>
                      handleChange("isDefault", checked === true)
                    }
                    aria-describedby="credential-default-help"
                  />
                  <FieldContent>
                    <FieldLabel htmlFor="credential-default">
                      Mark as default
                    </FieldLabel>
                    <FieldDescription id="credential-default-help">
                      Shown as Default when you pick credentials for an
                      environment.
                    </FieldDescription>
                  </FieldContent>
                </Field>
              </FieldGroup>

              <DialogFooter>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={onClose}
                  disabled={saving}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? <Spinner aria-hidden /> : null}
                  {credential ? "Save changes" : "Add credentials"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
};

export default CloudCredentialModal;
