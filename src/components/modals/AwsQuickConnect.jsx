import { useEffect, useState } from "react";
import { Check, CircleCheck, Copy, ExternalLink } from "lucide-react";
import {
  AWS_CLOUDSHELL_URL,
  AWS_CONNECT_COMMAND,
  parseConnectLine,
} from "../../utils/awsQuickConnect";
import { useOnboarding } from "../../contexts/OnboardingContext";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// One step: its number on a marker like the wizard stepper's, then its
// content. The marker is decorative; each title keeps its "1. " for screen
// readers, so the accessible names stay the same.
const Step = ({ number, children }) => (
  <li className="flex min-w-0 gap-3">
    <span
      aria-hidden
      className="flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-medium text-muted-foreground tabular-nums ring-1 ring-border"
    >
      {number}
    </span>
    <div className="flex min-w-0 flex-1 flex-col items-start gap-2 pt-0.5">
      {children}
    </div>
  </li>
);

// Three steps a person without IAM knowledge can follow: open the AWS terminal,
// paste one command, paste back the one line it prints (OP-284, v1).
const AwsQuickConnect = ({ onSave, onUseKeys }) => {
  const [opened, setOpened] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pasted, setPasted] = useState("");
  const parsed = parseConnectLine(pasted);
  const wrongLine = Boolean(pasted.trim() && !parsed);
  const recognized = Boolean(parsed);

  // The setup guide follows these three steps while the dialog is open.
  const setGuideProgress = useOnboarding()?.setAwsProgress;
  useEffect(() => {
    setGuideProgress?.({ opened, copied, parsed: recognized });
  }, [setGuideProgress, opened, copied, recognized]);
  useEffect(() => () => setGuideProgress?.(null), [setGuideProgress]);

  const copyCommand = async () => {
    try {
      await navigator.clipboard.writeText(AWS_CONNECT_COMMAND);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const connect = (e) => {
    e.preventDefault();
    if (!parsed) return;
    onSave({
      provider: "aws",
      name: `AWS ${parsed.accountId}`,
      identifier: parsed.accountId,
      isDefault: true,
      credentials: {
        accessKey: parsed.accessKey,
        secretKey: parsed.secretKey,
      },
    });
  };

  return (
    // min-w-0 down the grid: the command's long lines scroll inside its box
    // instead of widening the dialog.
    <form onSubmit={connect} className="grid min-w-0 gap-4">
      <ol className="grid min-w-0 gap-4">
        <Step number={1}>
          <div className="flex flex-col gap-1">
            <h3 className="text-sm font-medium">
              <span className="sr-only">1. </span>Open the AWS terminal
            </h3>
            <p className="text-xs text-muted-foreground">
              Sign in to your AWS account. A terminal called CloudShell opens.
            </p>
          </div>
          <Button asChild variant="secondary">
            <a
              href={AWS_CLOUDSHELL_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpened(true)}
              data-guide="aws-open-cloudshell"
            >
              Open AWS CloudShell
              <ExternalLink aria-hidden />
            </a>
          </Button>
        </Step>

        <Step number={2}>
          <h3 className="text-sm font-medium">
            <span className="sr-only">2. </span>Copy this command, paste it into
            the terminal and press Enter
          </h3>
          <pre className="max-h-28 w-full overflow-auto rounded-lg border bg-muted/40 p-3 font-mono text-xs leading-5">
            {AWS_CONNECT_COMMAND}
          </pre>
          <Button
            type="button"
            variant="secondary"
            onClick={copyCommand}
            data-guide="aws-copy-command"
          >
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
            {copied ? "Copied" : "Copy command"}
          </Button>
        </Step>

        <Step number={3}>
          <Label htmlFor="aws-connect-line" className="block leading-snug">
            <span className="sr-only">3. </span>Paste the line it prints,
            starting with openprime:
          </Label>
          <Input
            id="aws-connect-line"
            data-guide="aws-paste-line"
            type="password"
            autoComplete="off"
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            placeholder="openprime:123456789012:AKIA..."
            className="font-mono"
            aria-invalid={wrongLine || undefined}
            aria-describedby={wrongLine ? "aws-connect-line-error" : undefined}
          />
          {/* Always mounted, so the recognized account is read out; the
              line under the field is its visible copy. */}
          <p role="status" className="sr-only">
            {parsed ? `AWS account ${parsed.accountId} recognized` : ""}
          </p>
          {parsed ? (
            <p aria-hidden className="flex items-center gap-1.5 text-sm">
              <CircleCheck className="size-4 text-primary" aria-hidden />
              AWS account {parsed.accountId} recognized
            </p>
          ) : null}
          {wrongLine ? (
            <FieldError id="aws-connect-line-error">
              That is not the line the command prints. Copy the whole line that
              starts with openprime:
            </FieldError>
          ) : null}
        </Step>
      </ol>

      <p className="text-xs text-muted-foreground">
        The command creates a user called openprime with full access to this AWS
        account, so OpenPrime and your pipeline can build infrastructure in it.
        Use an AWS account meant for this.
      </p>

      <DialogFooter className="sm:items-center sm:justify-between">
        <Button
          type="button"
          variant="link"
          onClick={onUseKeys}
          className="px-0"
        >
          I already have an access key
        </Button>
        <Button type="submit" disabled={!parsed} data-guide="aws-connect">
          Connect
        </Button>
      </DialogFooter>
    </form>
  );
};

export default AwsQuickConnect;
