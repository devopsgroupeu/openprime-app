import { useEffect, useState } from "react";
import { CircleCheck, ExternalLink, Rocket } from "lucide-react";
import { Callout } from "@/components/shared/callout";
import { CopyButton } from "@/components/shared/copy-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { githubPages, gitlabPages } from "../../utils/repoAddress";
import {
  AWS_CLOUDSHELL_URL,
  AWS_CONNECT_COMMAND,
  parseConnectLine,
} from "../../utils/awsQuickConnect";
import { generateSshKeyPair } from "../../utils/sshKeyPair";
import {
  DEPLOY_PARTS,
  GITLAB_DEPLOY_PARTS,
  MANUAL_DEPLOY_PARTS,
} from "./guideSteps";

// Step 5 of the setup guide (OP-283): starting the generated pipeline and
// approving it on GitHub, with every page linked. On a repository connected
// through the GitHub App (`managed`), OpenPrime set the Argo CD key and the
// secrets when it pushed, so those two parts are left out: following them
// would add a second key and overwrite the secrets OpenPrime set. An older
// environment on an SSH repository sets them by hand, every value one click
// from the clipboard. A GitLab repository (`host` "gitlab") has the same
// parts the GitLab way: CI/CD variables, the job token's push permission and
// the pipeline's three manual jobs (templates/.gitlab-ci.yml). The pipeline (templates/.github/workflows/
// terraform-deploy.yml) reads three repository secrets: the AWS key, and the
// private half of a read-only deploy key Argo CD pulls the repository with
// (OP-265; the Kubernetes stack always runs and requires it). An apply stops
// twice for approval, AWS first, then Kubernetes; each request is a GitHub
// issue that expires after 55 minutes (templates/.github/scripts/
// wait-for-approval.sh).
//
// Nothing secret is kept: the AWS line is split in the browser, and the Argo
// CD key exists only while this dialog is open.

const MASK = "\u2022".repeat(12);

// Inline text actions, as elsewhere in the app.
const INLINE_ACTION =
  "rounded-sm text-foreground underline underline-offset-2 outline-none hover:text-foreground/80 focus-visible:ring-2 focus-visible:ring-ring";
const STEPS = "list-decimal space-y-1 pl-5 text-sm text-muted-foreground";
const EMPHASIS = "font-medium text-foreground";

const LinkButton = ({ href, children }) =>
  href ? (
    <Button asChild variant="secondary">
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
        <ExternalLink aria-hidden />
      </a>
    </Button>
  ) : null;

// One part of the deployment: its number on a marker like the wizard
// stepper's, then its content. The marker is decorative; the heading keeps
// its "1. " for screen readers.
const Section = ({ number, title, children }) => (
  <li className="flex gap-3">
    <span
      aria-hidden
      className="flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-medium text-muted-foreground tabular-nums ring-1 ring-border"
    >
      {number}
    </span>
    <div className="flex min-w-0 flex-1 flex-col items-start gap-3 pt-0.5">
      <h3 className="text-sm font-medium">
        <span className="sr-only">{`${number}. `}</span>
        {title}
      </h3>
      {children}
    </div>
  </li>
);

// `onCloseAutoFocus`: where the focus goes when it closes (the step row that
// opened it); by default, to the opener.
const DeployGuideDialog = ({
  isOpen,
  repoUrl,
  managed = false,
  host = "github",
  rememberedAwsKey,
  onClose,
  onDone,
  onCloseAutoFocus,
}) => {
  const [line, setLine] = useState("");
  const [argoKey, setArgoKey] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [keyError, setKeyError] = useState("");
  const [showCommand, setShowCommand] = useState(false);
  const [pasting, setPasting] = useState(false);
  // The key connected in step 1 of the guide, if this page still has it;
  // a line pasted here takes its place.
  const aws =
    parseConnectLine(line) || (line.trim() ? null : rememberedAwsKey || null);
  const askForLine = !rememberedAwsKey || pasting;
  const wrongLine = Boolean(line.trim() && !aws);
  const gitlab = !managed && host === "gitlab";
  const github = gitlab ? null : githubPages(repoUrl);
  const lab = gitlab ? gitlabPages(repoUrl) : null;
  const pages = github || lab;
  let parts = MANUAL_DEPLOY_PARTS;
  if (managed) parts = DEPLOY_PARTS;
  else if (gitlab) parts = GITLAB_DEPLOY_PARTS;
  // Starting comes after the manual parts, when there are any.
  const startAt = parts.length - 1;

  // Closed means forgotten: the line carries the AWS secret.
  useEffect(() => {
    if (isOpen) return;
    setLine("");
    setArgoKey(null);
    setKeyError("");
    setShowCommand(false);
    setPasting(false);
  }, [isOpen]);

  const createArgoKey = async () => {
    setGenerating(true);
    setKeyError("");
    try {
      setArgoKey(await generateSshKeyPair());
    } catch (error) {
      setKeyError(error.message || "The key could not be created.");
    } finally {
      setGenerating(false);
    }
  };

  const secrets = [
    {
      name: "AWS_ACCESS_KEY_ID",
      value: aws?.accessKey,
      shown: aws?.accessKey || "From the line above",
    },
    {
      name: "AWS_SECRET_ACCESS_KEY",
      value: aws?.secretKey,
      shown: aws ? MASK : "From the line above",
    },
    {
      // GitLab passes variables as they are: Terraform reads this exact case.
      name: gitlab ? "TF_VAR_git_repo_ssh_key" : "TF_VAR_GIT_REPO_SSH_KEY",
      value: argoKey?.privateKey,
      shown: argoKey ? "Argo CD private key" : "Create it in step 1",
    },
  ];

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      {/* Only Escape and the close buttons close it: a stray click outside
          would throw away the pasted line and the Argo CD key. */}
      <DialogContent
        size="lg"
        className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 p-0"
        onInteractOutside={(event) => event.preventDefault()}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader className="border-b p-4 pr-12">
          <DialogTitle className="flex items-center gap-2">
            <Rocket
              className="size-4 shrink-0 text-muted-foreground"
              aria-hidden
            />
            Start the deployment
          </DialogTitle>
          <DialogDescription>
            {managed
              ? "Your repository's pipeline builds everything in your AWS account. OpenPrime set its secrets and the Argo CD key when it pushed. Start it and approve it on GitHub."
              : `Your repository's pipeline builds everything in your AWS account. It needs a few things on ${gitlab ? "GitLab" : "GitHub"} first. Keep this window open until you are done.`}
          </DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
          {!pages && (
            <Callout variant="warning">
              Your repository is not on GitHub or GitLab, so there are no links
              here. The steps are the same with your Git provider.
            </Callout>
          )}

          <ol className="flex flex-col gap-6">
            {!managed && (
              <>
                <Section number={1} title={parts[0]}>
                  <p className="text-sm text-muted-foreground">
                    Argo CD runs in your cluster and reads the repository with a
                    key of its own. OpenPrime creates it here.
                  </p>
                  {argoKey ? (
                    <>
                      <div className="flex w-full items-center gap-2">
                        <code className="min-w-0 flex-1 truncate rounded-lg border bg-muted/40 px-2.5 py-1.5 font-mono text-xs text-muted-foreground">
                          {argoKey.publicKey}
                        </code>
                        <CopyButton
                          text={argoKey.publicKey}
                          label="Copy the Argo CD public key"
                        />
                      </div>
                      <LinkButton
                        href={github?.deployKeysNew || lab?.deployKeys}
                      >
                        Open deploy keys
                      </LinkButton>
                      <ol className={STEPS}>
                        {gitlab && <li>Click Add new key.</li>}
                        <li>Title: argocd. Paste the key into the Key box.</li>
                        {/* The opposite of OpenPrime's own key: this one must
                        not be able to push. */}
                        <li>
                          <Callout variant="warning">
                            <strong className="font-medium">
                              Leave{" "}
                              {gitlab
                                ? "Grant write permissions to this key"
                                : "Allow write access"}{" "}
                              unticked.
                            </strong>{" "}
                            Argo CD only reads.
                          </Callout>
                        </li>
                        <li>Click Add key.</li>
                      </ol>
                    </>
                  ) : (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={createArgoKey}
                      disabled={generating}
                    >
                      {generating ? <Spinner aria-hidden /> : null}
                      {generating
                        ? "Creating the key..."
                        : "Create the Argo CD key"}
                    </Button>
                  )}
                  {keyError && (
                    <p role="alert" className="text-sm text-destructive">
                      {keyError}
                    </p>
                  )}
                </Section>

                <Section number={2} title={parts[1]}>
                  {askForLine ? (
                    <div className="grid w-full gap-2">
                      <Label
                        htmlFor="deploy-guide-line"
                        className="block leading-5 font-normal text-muted-foreground"
                      >
                        Paste the line the AWS command printed in step 1 of the
                        guide. It is still in your AWS terminal. It is only
                        split here, never saved.
                      </Label>
                      <Input
                        id="deploy-guide-line"
                        type="password"
                        autoComplete="off"
                        value={line}
                        onChange={(event) => setLine(event.target.value)}
                        placeholder="openprime:123456789012:AKIA..."
                        className="font-mono"
                        aria-invalid={wrongLine || undefined}
                        aria-describedby={
                          wrongLine ? "deploy-guide-line-error" : undefined
                        }
                      />
                      {wrongLine && (
                        <FieldError id="deploy-guide-line-error">
                          That is not the line the command prints. Copy the
                          whole line that starts with openprime:
                        </FieldError>
                      )}
                      <p className="text-xs text-muted-foreground">
                        Lost it?{" "}
                        <button
                          type="button"
                          onClick={() => setShowCommand((open) => !open)}
                          aria-expanded={showCommand}
                          className={INLINE_ACTION}
                        >
                          Run the AWS command again
                        </button>
                        . It makes a new key and prints a new line.
                      </p>
                      {showCommand && (
                        <div className="flex flex-wrap items-center gap-2">
                          <Button asChild variant="secondary">
                            <a
                              href={AWS_CLOUDSHELL_URL}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              Open AWS CloudShell
                              <ExternalLink aria-hidden />
                            </a>
                          </Button>
                          <CopyButton
                            text={AWS_CONNECT_COMMAND}
                            label="Copy the AWS command"
                            visibleLabel="Copy"
                          />
                        </div>
                      )}
                    </div>
                  ) : (
                    <Callout
                      variant="neutral"
                      icon={CircleCheck}
                      className="w-full"
                    >
                      The AWS key from step 1 is filled in below. It is kept
                      only while this page is open.{" "}
                      <button
                        type="button"
                        onClick={() => setPasting(true)}
                        className={INLINE_ACTION}
                      >
                        Paste a different line
                      </button>
                    </Callout>
                  )}
                  {/* Fixed columns, so on a phone the long names wrap and every
                  copy button stays in view instead of scrolling sideways. */}
                  <div className="w-full overflow-x-auto rounded-xl ring-1 ring-border ring-inset">
                    <table className="w-full table-fixed text-left text-xs">
                      <thead>
                        <tr className="text-muted-foreground">
                          <th className="w-[55%] px-3 py-2 font-medium">
                            Name
                          </th>
                          <th className="px-3 py-2 font-medium">Secret</th>
                        </tr>
                      </thead>
                      <tbody>
                        {secrets.map((secret) => (
                          <tr key={secret.name} className="border-t">
                            <td className="px-3 py-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <code className="min-w-0 font-mono break-all text-foreground">
                                  {secret.name}
                                </code>
                                <CopyButton
                                  text={secret.name}
                                  label={`Copy the name ${secret.name}`}
                                  size="icon-xs"
                                />
                              </div>
                            </td>
                            <td className="px-3 py-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate text-muted-foreground">
                                  {secret.shown}
                                </span>
                                {/* Off until there is a value to copy; the
                                fieldset disables the button inside. */}
                                <fieldset
                                  disabled={!secret.value}
                                  className="flex shrink-0"
                                >
                                  <CopyButton
                                    text={secret.value}
                                    label={`Copy the secret for ${secret.name}`}
                                    size="icon-xs"
                                  />
                                </fieldset>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {gitlab ? (
                    <>
                      <LinkButton href={lab?.variables}>
                        Open CI/CD variables
                      </LinkButton>
                      <p className="text-sm text-muted-foreground">
                        For each row: click Add variable, paste the name as the
                        Key and the secret as the Value, then click Add
                        variable.
                      </p>
                      {/* The generated pipeline's GitLab-only catches; see
                          the comments in templates/.gitlab-ci.yml. */}
                      <Callout variant="warning">
                        Variables are protected by default and only reach
                        protected branches. Protect the branch you deploy from,
                        or clear Protect variable on each one.
                      </Callout>
                      <LinkButton href={lab?.jobToken}>
                        Open job token permissions
                      </LinkButton>
                      <p className="text-sm text-muted-foreground">
                        Turn on{" "}
                        <strong className={EMPHASIS}>
                          Allow Git push requests to the repository
                        </strong>
                        . The pipeline commits the values Argo CD deploys back
                        to the repository.
                      </p>
                    </>
                  ) : (
                    <>
                      <LinkButton href={github?.secretsNew}>
                        Open New secret
                      </LinkButton>
                      <p className="text-sm text-muted-foreground">
                        For each row: paste the name, paste the secret, click
                        Add secret. Then open the page again for the next row.
                      </p>
                    </>
                  )}
                </Section>
              </>
            )}

            {gitlab ? (
              <>
                <Section number={startAt} title={parts[2]}>
                  <LinkButton href={lab?.pipelines}>Open pipelines</LinkButton>
                  <ol className={STEPS}>
                    <li>
                      OpenPrime&apos;s push already started a pipeline. If it
                      failed because the variables were missing, click{" "}
                      <strong className={EMPHASIS}>New pipeline</strong>.
                    </li>
                    <li>Leave the branch as it is.</li>
                    <li>
                      Click <strong className={EMPHASIS}>New pipeline</strong>{" "}
                      below the form.
                    </li>
                  </ol>
                  <p className="text-xs text-muted-foreground">
                    It checks the code and prepares a plan first, then waits for
                    you.
                  </p>
                </Section>

                <Section number={startAt + 1} title={parts[3]}>
                  {/* The manual jobs of templates/.gitlab-ci.yml, in order. */}
                  <ol className={STEPS}>
                    <li>
                      Open the pipeline. Once{" "}
                      <code className="font-mono text-xs">plan:aws</code> has
                      passed, click Run on{" "}
                      <code className="font-mono text-xs">apply:aws</code>.
                    </li>
                    <li>
                      When the AWS part is built (with a cluster this takes 15
                      minutes or more), run{" "}
                      <code className="font-mono text-xs">plan:k8s</code>.
                    </li>
                    <li>
                      When it has passed, run{" "}
                      <code className="font-mono text-xs">apply:k8s</code>.
                    </li>
                  </ol>
                </Section>
              </>
            ) : (
              <>
                <Section number={startAt} title={DEPLOY_PARTS[0]}>
                  <LinkButton href={pages?.workflow}>
                    Open Terraform Deployment
                  </LinkButton>
                  {/* Labels as GitHub shows them for this workflow's
                  workflow_dispatch inputs (terraform-deploy.yml). */}
                  <ol className={STEPS}>
                    <li>
                      Click <strong className={EMPHASIS}>Run workflow</strong>{" "}
                      on the right, above the list of runs.
                    </li>
                    <li>Leave the branch as it is.</li>
                    <li>
                      Under{" "}
                      <strong className={EMPHASIS}>
                        Terraform action to run
                      </strong>
                      , choose <strong className={EMPHASIS}>apply</strong>.
                    </li>
                    <li>
                      Leave{" "}
                      <strong className={EMPHASIS}>
                        Destroy without taking a final DB snapshot
                      </strong>{" "}
                      unticked.
                    </li>
                    <li>
                      Click the green{" "}
                      <strong className={EMPHASIS}>Run workflow</strong> button.
                    </li>
                  </ol>
                  <p className="text-xs text-muted-foreground">
                    The run shows up in the list after a few seconds. It
                    prepares a plan first, then waits for your approval.
                  </p>
                </Section>

                <Section number={startAt + 1} title={DEPLOY_PARTS[1]}>
                  <LinkButton href={pages?.issues}>Open issues</LinkButton>
                  <ol className={STEPS}>
                    <li>
                      Open the issue{" "}
                      <strong className={EMPHASIS}>
                        Approve Terraform apply (AWS)
                      </strong>
                      . It appears a few minutes after the start, once the plan
                      is ready.
                    </li>
                    <li>
                      <span className="inline-flex flex-wrap items-center gap-2">
                        Post this comment:
                        <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">
                          approve
                        </code>
                        <CopyButton
                          text="approve"
                          label="Copy approve"
                          size="icon-xs"
                        />
                      </span>
                    </li>
                    <li>
                      When the AWS part is built (with a cluster this takes 15
                      minutes or more), a second issue appears:{" "}
                      <strong className={EMPHASIS}>
                        Approve Terraform apply (Kubernetes)
                      </strong>
                      . Approve it the same way.
                    </li>
                  </ol>
                  <p className="text-xs text-muted-foreground">
                    Each request expires after 55 minutes.
                  </p>
                </Section>
              </>
            )}
          </ol>
        </div>

        <DialogFooter className="border-t p-4">
          <Button type="button" variant="ghost" onClick={onClose}>
            Close
          </Button>
          <Button type="button" onClick={onDone}>
            {gitlab ? "All three run, done" : "Both approved, done"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default DeployGuideDialog;
