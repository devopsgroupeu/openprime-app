import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import {
  Check,
  ChevronUp,
  CircleCheck,
  ExternalLink,
  Minus,
} from "lucide-react";
import { Callout } from "@/components/shared/callout";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useOnboarding } from "../../contexts/OnboardingContext";
import { useToast } from "../../contexts/ToastContext";
import authService from "../../services/authService";
import CloudCredentialModal from "../modals/CloudCredentialModal";
import GuideSpotlight from "./GuideSpotlight";
import DeployGuideDialog from "./DeployGuideDialog";
import {
  GITHUB_NEW_REPO_URL,
  STEPS,
  STEP_ORDER,
  awsPoints,
  pushPoint,
  repoUrlOf,
  whereHint,
  wizardPoints,
} from "./guideSteps";
import { normalizeRepoAddress } from "../../utils/repoAddress";

// The setup guide (OP-283): a panel in the bottom-left corner of every page
// until the first environment runs. Same five steps and words everywhere, the
// current one opened up into what to do on this page. "Show me where" rings
// the element and explains the click (GuideSpotlight). It collapses to one
// line but does not go away until all five steps are done. Aura keeps the
// bottom-right corner.
//
// Above dialogs (z-70 > z-50), so it stays usable while the AWS dialog is
// open; under them (z-40) while its own modal deploy guide is open, which
// makes the dock inert anyway, so that dialog keeps the standard layers and
// its tooltips and toasts show above it. From md up it sits in the content
// area while the sidebar is expanded, clear of the sidebar's user menu; while
// a dialog is open the sidebar is under its scrim, so the dock goes back to
// the corner, beside the centered dialog instead of over it. Like the Aura
// launcher it moves up while a SaveBar is on screen, and above the wizard's
// footer (Back, Continue). On phones it leaves room for the launcher.

const WIZARD_CREATE = "/environments/create";

// The wizard stepper's markers (wizard-page/WizardStepSidebar.jsx).
const MARKER =
  "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-medium tabular-nums";

// The inline link of the wizard (SshKeyTabs, BasicConfigStep).
const INLINE_LINK =
  "rounded-sm text-foreground underline underline-offset-2 outline-none hover:text-foreground/80 focus-visible:ring-2 focus-visible:ring-ring";

const detailIdOf = (pathname) => {
  const id = pathname.match(/^\/environments\/([^/]+)\/?$/)?.[1];
  return id && id !== "create" ? id : null;
};

const ProgressRing = ({ done, size }) => {
  const radius = 15;
  const length = 2 * Math.PI * radius;
  return (
    <svg
      viewBox="0 0 40 40"
      width={size}
      height={size}
      aria-hidden="true"
      className="shrink-0"
    >
      <circle
        cx="20"
        cy="20"
        r={radius}
        fill="none"
        strokeWidth="4"
        className="stroke-border"
      />
      <circle
        cx="20"
        cy="20"
        r={radius}
        fill="none"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray={`${(length * done) / STEP_ORDER.length} ${length}`}
        transform="rotate(-90 20 20)"
        className="stroke-primary"
      />
      <text
        x="20"
        y="24"
        textAnchor="middle"
        className="fill-current text-xs font-semibold tabular-nums"
      >
        {done}/{STEP_ORDER.length}
      </text>
    </svg>
  );
};

// Step 2's done state. OpenPrime cannot see a repository created on GitHub, so
// the step asks for the one thing the user needs next anyway: its address.
// Pasting it is "done", and the wizard fills it in later.
const RepoAddressForm = ({ onSave }) => {
  const [value, setValue] = useState("");
  const [invalid, setInvalid] = useState(false);
  const input = useRef(null);

  // Back from GitHub in another tab: the cursor is already where the address
  // goes.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && !input.current?.value) {
        input.current?.focus();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  const submit = (event) => {
    event.preventDefault();
    const address = normalizeRepoAddress(value);
    if (address) onSave(address);
    else setInvalid(true);
  };

  return (
    <form onSubmit={submit} className="flex w-full flex-col items-start gap-2">
      <Field className="gap-1.5">
        <FieldLabel htmlFor="guide-repo-address">
          Created it? Paste the address from your browser:
        </FieldLabel>
        <Input
          id="guide-repo-address"
          ref={input}
          type="text"
          autoComplete="off"
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setInvalid(false);
          }}
          placeholder="https://github.com/you/infra"
          aria-invalid={invalid}
          aria-describedby={invalid ? "guide-repo-address-error" : undefined}
          className="font-mono"
        />
        {invalid && (
          <FieldError id="guide-repo-address-error" className="text-xs">
            That is not a repository address. Open the repository on GitHub and
            copy the address from your browser&apos;s address bar.
          </FieldError>
        )}
      </Field>
      <Button type="submit" disabled={!value.trim()}>
        Continue
      </Button>
    </form>
  );
};

const GuideDock = () => {
  const guide = useOnboarding();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const toast = useToast();
  const [targetFound, setTargetFound] = useState(false);
  const [deployGuideOpen, setDeployGuideOpen] = useState(false);
  const [justDone, setJustDone] = useState(null);
  const previous = useRef(undefined);
  const ready = Boolean(guide?.ready);
  const current = guide?.current ?? null;
  const setShowing = guide?.setShowing;
  const closeShowing = useCallback(() => setShowing?.(false), [setShowing]);
  const closeDeployGuide = useCallback(() => setDeployGuideOpen(false), []);
  // The toast API is a new object on every render; an effect depending on it
  // would re-run and cancel its own timer.
  const toastRef = useRef(toast);
  toastRef.current = toast;

  // A step just ticked: say so in the panel for a moment, so the user sees
  // their action counted before the next step takes its place.
  useEffect(() => {
    if (!ready) return undefined;
    const before = previous.current;
    previous.current = current;
    if (before === undefined || before === null || before === current) {
      return undefined;
    }
    if (current === null) {
      toastRef.current.success("Your first environment is set up.");
      return undefined;
    }
    if (STEP_ORDER.indexOf(current) < STEP_ORDER.indexOf(before)) {
      return undefined;
    }
    // Creating an environment with a repository ticks two steps at once; the
    // one right before the new current step is what the user just did.
    setJustDone(STEPS[STEP_ORDER[STEP_ORDER.indexOf(current) - 1]].doneText);
    const timer = setTimeout(() => setJustDone(null), 8000);
    return () => clearTimeout(timer);
  }, [ready, current]);

  if (!guide?.active) return null;

  const stepIndex = STEP_ORDER.indexOf(current);
  const onWizard = pathname === WIZARD_CREATE && guide.wizard;
  const deployGuideShown = deployGuideOpen && current === "deploy";
  const detailEnv = detailIdOf(pathname)
    ? guide.environments.find((env) => String(env.id) === detailIdOf(pathname))
    : null;

  let points = null;
  if (current === "aws" && guide.awsProgress) {
    points = awsPoints(guide.awsProgress);
  } else if (current === "environment" && onWizard) {
    points = wizardPoints(guide.wizard);
  } else if (current === "push" && detailEnv) {
    points = [pushPoint(detailEnv)];
  }
  const point = points?.find((item) => !item.done) ?? null;
  // Finished sub-steps share one line, except one whose page can be opened
  // again (the deploy keys link).
  const doneItems = (points || []).filter((item) => item.done && !item.link);
  const doneTitles = STEP_ORDER.filter(
    (id, index) => guide.steps[index].done,
  ).map((id) => STEPS[id].title);
  // The guide cannot see GitHub; opening the deploy keys page counts as done.
  const markDeployKeysOpened = () =>
    guide.setWizard((prev) => prev && { ...prev, deployKeysOpened: true });
  const hint = onWizard ? whereHint(point, guide.wizard) : null;

  const saveAwsCredential = async (credentialData) => {
    try {
      await authService.post("/cloud-credentials", credentialData);
      guide.rememberAwsKey(credentialData.credentials);
      guide.closeConnectAws();
      guide.refresh();
      toast.success("AWS account connected");
    } catch (error) {
      const message =
        error.data?.error || error.message || "Could not connect AWS";
      toast.error(message, { title: "AWS connection failed", duration: 7000 });
    }
  };

  const description =
    current === "environment" && onWizard
      ? `One form in ${guide.wizard.partCount} parts. You are in part ${guide.wizard.part}: ${guide.wizard.partTitle}.`
      : STEPS[current].description;

  // One primary per step: its forward action. Step 2's is the form's
  // Continue, so Open GitHub is secondary there.
  const actions = {
    aws: !guide.awsProgress && (
      <Button type="button" onClick={guide.connectAws}>
        Connect AWS
      </Button>
    ),
    repo: (
      <>
        <Button asChild variant="secondary">
          <a
            href={GITHUB_NEW_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open GitHub
            <ExternalLink aria-hidden="true" />
          </a>
        </Button>
        <RepoAddressForm onSave={guide.saveRepoUrl} />
      </>
    ),
    environment: !onWizard && (
      <Button type="button" onClick={() => navigate(WIZARD_CREATE)}>
        Create environment
      </Button>
    ),
    push: !detailEnv && guide.pushTarget && (
      <Button
        type="button"
        onClick={() => navigate(`/environments/${guide.pushTarget.id}`)}
      >
        Open environment
      </Button>
    ),
    deploy: (
      <>
        <Button type="button" onClick={() => setDeployGuideOpen(true)}>
          Show me how
        </Button>
        <Button type="button" variant="ghost" onClick={guide.markDeployed}>
          Mark as done
        </Button>
      </>
    ),
  }[current];

  return (
    <>
      <div
        className={cn(
          "fixed bottom-4 left-4 z-[70] transition-transform duration-(--dur-slow) ease-(--ease-out) md:group-has-[[data-slot=sidebar][data-state=expanded]]/sidebar-wrapper:[body:not(:has([data-slot$=dialog-content]))_&]:translate-x-(--sidebar-width) [body:has([data-slot=save-bar])_&]:bottom-24 [body:has([data-slot=wizard-footer])_&]:bottom-20",
          deployGuideShown && "z-40",
        )}
      >
        {guide.collapsed ? (
          <button
            type="button"
            onClick={() => guide.setCollapsed(false)}
            className="flex max-w-[calc(100vw-6rem)] items-center gap-2.5 rounded-full border bg-popover py-1.5 pr-3.5 pl-1.5 text-left text-sm font-medium text-popover-foreground shadow-lg transition-colors duration-(--dur-fast) outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring max-md:min-h-11"
          >
            <ProgressRing done={guide.doneCount} size={30} />
            <span className="min-w-0 truncate tabular-nums">
              <span className="sr-only">Open the setup guide. </span>
              Step {stepIndex + 1} of {STEP_ORDER.length} ·{" "}
              {STEPS[current].title}
            </span>
            <ChevronUp
              className="size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
          </button>
        ) : (
          <aside
            aria-label="Setup guide"
            data-slot="guide-dock-panel"
            className="flex max-h-[calc(100dvh-6rem)] w-75 max-w-[calc(100vw-6rem)] flex-col overflow-hidden rounded-xl border bg-popover text-sm text-popover-foreground shadow-lg [body:has([data-slot=save-bar])_&]:max-h-[calc(100dvh-11rem)] [body:has([data-slot=wizard-footer])_&]:max-h-[calc(100dvh-10rem)]"
          >
            <div className="flex shrink-0 items-center gap-3 border-b py-3 pr-2 pl-3">
              <ProgressRing done={guide.doneCount} size={40} />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-muted-foreground tabular-nums">
                  Setup guide · {guide.doneCount} of {STEP_ORDER.length} done
                </p>
                <h2 className="leading-snug font-medium">
                  Step {stepIndex + 1}: {STEPS[current].title}
                </h2>
              </div>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => guide.setCollapsed(true)}
                    aria-label="Collapse the setup guide"
                  >
                    <Minus aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                {/* On the dock's layer: at the default z-50 the panel
                    would cover most of it. */}
                <TooltipContent className="z-[70]">
                  Collapse the setup guide
                </TooltipContent>
              </Tooltip>
            </div>

            <div className="min-h-0 overflow-y-auto">
              {justDone && (
                <div role="status" className="mx-3 mt-3">
                  <Callout
                    variant="neutral"
                    icon={CircleCheck}
                    title={justDone}
                  >
                    Next step below.
                  </Callout>
                </div>
              )}
              <ol className="flex flex-col gap-0.5 p-2">
                {/* Finished steps take one line between them; the ring and the
                    header already count them. */}
                {doneTitles.length > 0 && (
                  <li
                    title={doneTitles.join(", ")}
                    className="flex items-center gap-3 px-2 py-1.5 text-xs text-muted-foreground"
                  >
                    <span className={cn(MARKER, "bg-primary/10 text-primary")}>
                      <Check className="size-3.5" aria-hidden="true" />
                    </span>
                    <span className="truncate">
                      Done: {doneTitles.join(" · ")}
                    </span>
                  </li>
                )}
                {STEP_ORDER.map((id, index) => {
                  if (guide.steps[index].done) return null;
                  const isCurrent = id === current;
                  return (
                    <li
                      key={id}
                      aria-current={isCurrent ? "step" : undefined}
                      className={cn(
                        "flex gap-3 rounded-lg px-2",
                        isCurrent ? "bg-muted/40 py-2" : "py-1.5",
                      )}
                    >
                      <span
                        className={cn(
                          MARKER,
                          isCurrent
                            ? "text-primary ring-2 ring-primary"
                            : "text-muted-foreground ring-1 ring-border",
                        )}
                      >
                        {index + 1}
                      </span>
                      <div className="min-w-0 flex-1 pt-0.5">
                        <p
                          className={
                            isCurrent
                              ? "font-medium text-foreground"
                              : "text-muted-foreground"
                          }
                        >
                          {STEPS[id].title}
                        </p>
                        {isCurrent && (
                          <div className="mt-1.5 space-y-2.5">
                            <p className="text-xs text-muted-foreground">
                              {description}
                            </p>
                            {points && (
                              <ol className="space-y-1">
                                {doneItems.length > 0 && (
                                  <li
                                    title={doneItems
                                      .map((item) => item.label)
                                      .join(", ")}
                                    className="flex items-center gap-2 text-xs text-muted-foreground"
                                  >
                                    <Check
                                      className="size-3 shrink-0 text-primary"
                                      aria-hidden="true"
                                    />
                                    <span className="truncate line-through">
                                      {doneItems
                                        .map((item) => item.label)
                                        .join(" · ")}
                                    </span>
                                  </li>
                                )}
                                {points
                                  .filter((item) => !doneItems.includes(item))
                                  .map((item) => (
                                    <li
                                      key={item.label}
                                      aria-current={
                                        item === point ? "step" : undefined
                                      }
                                      className={cn(
                                        "flex items-center gap-2 text-xs",
                                        item === point
                                          ? "font-medium text-foreground"
                                          : "text-muted-foreground",
                                      )}
                                    >
                                      <span
                                        aria-hidden="true"
                                        className={cn(
                                          "size-2 shrink-0 rounded-full",
                                          item.done
                                            ? "bg-muted-foreground"
                                            : item === point
                                              ? "bg-primary"
                                              : "ring-1 ring-border ring-inset",
                                        )}
                                      />
                                      <span
                                        className={cn(
                                          "min-w-0 flex-1",
                                          item.done && "line-through",
                                        )}
                                      >
                                        {item.label}
                                      </span>
                                      {item.link && item.done && (
                                        <a
                                          href={item.link.href}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className={cn(
                                            INLINE_LINK,
                                            "shrink-0",
                                          )}
                                        >
                                          Open again
                                        </a>
                                      )}
                                      {/* Next to the thing it shows, instead of a
                                          bar of its own under the panel. */}
                                      {item === point && (
                                        <button
                                          type="button"
                                          disabled={!targetFound}
                                          aria-pressed={guide.showing}
                                          onClick={() =>
                                            guide.setShowing(!guide.showing)
                                          }
                                          className={cn(
                                            INLINE_LINK,
                                            "shrink-0 disabled:cursor-not-allowed disabled:no-underline disabled:opacity-50",
                                          )}
                                        >
                                          Show me where
                                        </button>
                                      )}
                                    </li>
                                  ))}
                              </ol>
                            )}
                            {point?.link && (
                              <div className="space-y-2">
                                <Button asChild>
                                  <a
                                    href={point.link.href}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={markDeployKeysOpened}
                                    title={point.link.label}
                                  >
                                    Open deploy keys
                                    <ExternalLink aria-hidden="true" />
                                  </a>
                                </Button>
                                <ol className="list-decimal space-y-1.5 pl-4 text-xs text-muted-foreground">
                                  <li>Paste the key into the Key box.</li>
                                  {/* Easy to miss on GitHub's form, and without
                                      it every push is refused. */}
                                  <li>
                                    <Callout
                                      variant="warning"
                                      className="text-xs"
                                    >
                                      <strong className="font-medium">
                                        Tick Allow write access.
                                      </strong>{" "}
                                      Without it, OpenPrime cannot send your
                                      code to the repository.
                                    </Callout>
                                  </li>
                                  <li>Click Add key.</li>
                                </ol>
                              </div>
                            )}
                            {hint && (
                              <p className="text-xs font-medium text-foreground">
                                {hint}
                              </p>
                            )}
                            {actions && (
                              <div className="flex flex-wrap items-center gap-2">
                                {actions}
                              </div>
                            )}
                            {STEPS[current].note && (
                              <p className="text-xs text-muted-foreground">
                                {STEPS[current].note}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          </aside>
        )}
      </div>

      <GuideSpotlight
        target={guide.collapsed ? null : point?.target}
        showing={guide.showing}
        title={point?.label}
        text={point?.text}
        onClose={closeShowing}
        onFound={setTargetFound}
      />

      <CloudCredentialModal
        provider="aws"
        isOpen={guide.connectingAws}
        onClose={guide.closeConnectAws}
        onSave={saveAwsCredential}
      />

      <DeployGuideDialog
        isOpen={deployGuideShown}
        repoUrl={repoUrlOf(guide.pushTarget) || guide.repoUrl}
        rememberedAwsKey={guide.connectedAwsKey}
        onClose={closeDeployGuide}
        onDone={() => {
          setDeployGuideOpen(false);
          guide.markDeployed();
        }}
      />
    </>
  );
};

export default GuideDock;
