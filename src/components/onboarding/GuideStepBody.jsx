import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router";
import { Check, CircleCheck, ExternalLink, Lock, MapPin } from "lucide-react";
import { Callout } from "@/components/shared/callout";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useOnboarding } from "../../contexts/OnboardingContext";
import { normalizeRepoAddress } from "../../utils/repoAddress";
import {
  GITHUB_NEW_REPO_URL,
  STEPS,
  STEP_ORDER,
  blockedBy,
  lockedHint,
  stepPreview,
  stepStatus,
} from "./guideSteps";
import { REPO_TARGET, useGuidePoints } from "./useGuidePoints";
import { useGuideTour } from "./useGuideTour";

// The inline link of the wizard (SshKeyTabs, BasicConfigStep).
const INLINE_LINK =
  "rounded-sm text-foreground underline underline-offset-2 outline-none hover:text-foreground/80 focus-visible:ring-2 focus-visible:ring-ring";

// Step 2's done state. OpenPrime cannot see a repository created on GitHub, so
// the step asks for the one thing the user needs next anyway: its address.
// Pasting it is "done", and the wizard fills it in later. The ids are per
// instance, so the form can show twice without sharing a label or an error;
// the highlight rings the field and Continue by their data-guide (one on
// screen: the Get started page's). Whether the field has an address goes to
// the guide, which ticks the tour's "Paste its address" with it. Continue is
// secondary: the row's one primary is "Show me how".
const RepoAddressForm = ({ onSave }) => {
  const id = `guide-repo-address-${useId()}`;
  const [value, setValue] = useState("");
  const [invalid, setInvalid] = useState(false);
  const input = useRef(null);
  const guide = useOnboarding();
  const setRepoProgress = guide?.setRepoProgress;
  const showing = Boolean(guide?.showing);
  const filled = Boolean(value.trim());

  useEffect(() => {
    if (!filled || !setRepoProgress) return undefined;
    setRepoProgress((progress) => ({ ...progress, address: true }));
    return () =>
      setRepoProgress((progress) => ({ ...progress, address: false }));
  }, [filled, setRepoProgress]);

  // Back from GitHub in another tab: the cursor is already where the address
  // goes. Not while the highlight shows: its card keeps the focus (taking it
  // away would end it), and its Next leads here.
  useEffect(() => {
    if (showing) return undefined;
    const onVisible = () => {
      if (document.visibilityState === "visible" && !input.current?.value) {
        input.current?.focus();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [showing]);

  const submit = (event) => {
    event.preventDefault();
    const address = normalizeRepoAddress(value);
    if (address) onSave(address);
    else setInvalid(true);
  };

  return (
    <form onSubmit={submit} className="flex w-full flex-col items-start gap-2">
      <Field className="gap-1.5">
        <FieldLabel htmlFor={id}>
          Created it? Paste the address from your browser:
        </FieldLabel>
        <Input
          id={id}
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
          aria-describedby={invalid ? `${id}-error` : undefined}
          data-guide={REPO_TARGET}
          className="font-mono"
        />
        {invalid && (
          <FieldError id={`${id}-error`} className="text-xs">
            That is not a repository address. Open the repository on GitHub and
            copy the address from your browser&apos;s address bar.
          </FieldError>
        )}
      </Field>
      <Button
        type="submit"
        variant="secondary"
        disabled={!filled}
        data-guide="repo-save"
      >
        Continue
      </Button>
    </form>
  );
};

// One muted line with a small icon: where a step is done, or where it is
// once done. A link when OpenPrime has a page for it.
const PlaceLine = ({ text, to, children }) => (
  <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
    <MapPin className="mt-px size-3.5 shrink-0" aria-hidden />
    <span className="min-w-0">
      {to ? (
        <Link to={to} className={INLINE_LINK}>
          {text}
        </Link>
      ) : (
        text
      )}
      {children}
    </span>
  </p>
);

/**
 * What to do for one step of the setup guide, on the Get started page (the
 * sidebar card and the top bar explain a step and show the way to it, see
 * GuideStepList). The current step: its description and note, where it is
 * done (`where`, Settings linked for AWS), "What you will do" there
 * (`stepPreview`, the labels of the points ahead; on a page that hosts the
 * step, its points with live ticks and "Show me where", the deploy keys
 * lines and the wizard's "go back" hint instead), then the row's one primary
 * button (`action`),
 * which runs the same click as the step's row (useGuideTour), and step 2's
 * form under it. A done step shows its doneText and where it is now
 * (`found`); a locked step (after the current one) its description and note
 * and a callout "Do step N first" with "Go to step N", the current step's
 * click (secondary: the current step's row, open on the same page, has the
 * primary).
 *
 * `onAction` runs before anything that takes the user elsewhere (a tour,
 * another page, a dialog, the saved repository address) and may return the
 * element the focus comes back to; the page puts the focus on its row and
 * returns it.
 *
 * The deploy dialog and the spotlight are mounted once in the shell
 * (GuideHost) and opened through the onboarding context.
 */
export default function GuideStepBody({ step, onAction }) {
  const guide = useOnboarding();
  const tour = useGuideTour();
  const id = useId();
  const { onWizard, detailEnv, points, point, doneItems, hint, description } =
    useGuidePoints();
  if (!guide?.ready || !STEP_ORDER.includes(step)) return null;

  const status = stepStatus(guide.steps, step);
  const { note, where, found, action: actionLabel } = STEPS[step];
  // The row's click, from here: the focus comes back to the row (or this
  // button) when the highlight or the dialog it starts ends.
  const run = (id) => (event) => tour(id, onAction?.() ?? event.currentTarget);

  if (status === "done") {
    // Where it is now: Settings, Environments, the pushed environment's
    // page; for the repository the address the wizard fills in.
    const pushed =
      step === "push"
        ? guide.environments.find((env) => env.last_push_status === "succeeded")
        : null;
    const address = step === "repo" ? guide.repoUrl : "";
    return (
      <div className="flex flex-col gap-2.5 text-sm">
        <p className="text-muted-foreground">{STEPS[step].description}</p>
        <p className="flex items-center gap-1.5 font-medium">
          <CircleCheck className="size-4 shrink-0 text-primary" aria-hidden />
          {STEPS[step].doneText}
        </p>
        {step !== "repo" || address ? (
          <PlaceLine
            text={found.text}
            to={found.to ?? (pushed ? `/environments/${pushed.id}` : null)}
          >
            {address ? (
              <>
                {" "}
                <span className="font-mono text-foreground wrap-anywhere">
                  {address}
                </span>
              </>
            ) : null}
          </PlaceLine>
        ) : null}
      </div>
    );
  }

  if (status === "locked") {
    const first = blockedBy(guide.steps);
    return (
      <div className="flex flex-col gap-2.5 text-sm">
        <p className="text-muted-foreground">{STEPS[step].description}</p>
        {note ? <p className="text-xs text-muted-foreground">{note}</p> : null}
        <Callout
          variant="neutral"
          icon={Lock}
          action={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={run(first.id)}
            >
              Go to step {first.number}
            </Button>
          }
        >
          {lockedHint(guide.steps)}
        </Callout>
      </div>
    );
  }

  // The guide cannot see GitHub; opening the deploy keys page counts as done.
  const markDeployKeysOpened = () =>
    guide.setWizard((prev) => prev && { ...prev, deployKeysOpened: true });

  // One primary per row, named after the action: the row's click. Step 2's
  // Open GitHub (the tour's first point) is secondary next to it, and its
  // form follows with a secondary Continue. Not on a page that already
  // hosts the step (the wizard, the environment's page).
  const primary = (
    <Button type="button" onClick={run(step)}>
      {actionLabel}
    </Button>
  );
  const actions = {
    aws: !guide.awsProgress && primary,
    repo: (
      <>
        {primary}
        <Button asChild variant="secondary">
          <a
            href={GITHUB_NEW_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            data-guide="repo-open-github"
            onClick={() =>
              guide.setRepoProgress((progress) => ({
                ...progress,
                opened: true,
              }))
            }
          >
            Open GitHub
            <ExternalLink aria-hidden="true" />
          </a>
        </Button>
      </>
    ),
    environment: !onWizard && primary,
    push: !detailEnv && guide.pushTarget && primary,
    deploy: (
      <>
        {primary}
        <Button type="button" variant="ghost" onClick={guide.markDeployed}>
          Mark as done
        </Button>
      </>
    ),
  }[step];

  // What the user then does there, before they go (none for step 2: its
  // form is right here).
  const preview = points
    ? []
    : stepPreview(step, {
        repoUrl: guide.repoUrl,
        pushTarget: guide.pushTarget,
      });

  return (
    <div className="flex flex-col gap-2.5 text-sm">
      <p className="text-muted-foreground">{description}</p>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
      <PlaceLine text={where.text} to={where.to} />
      {preview.length > 0 && (
        <div className="flex flex-col gap-1">
          <p id={`${id}-preview`} className="text-xs font-medium">
            What you will do
          </p>
          <ol
            aria-labelledby={`${id}-preview`}
            className="list-decimal space-y-1 pl-4 text-xs text-muted-foreground"
          >
            {preview.map((label) => (
              <li key={label}>{label}</li>
            ))}
          </ol>
        </div>
      )}
      {points && (
        <ol className="space-y-1">
          {doneItems.length > 0 && (
            <li
              title={doneItems.map((item) => item.label).join(", ")}
              className="flex items-center gap-2 text-xs text-muted-foreground"
            >
              <Check
                className="size-3 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span className="truncate line-through">
                {doneItems.map((item) => item.label).join(", ")}
              </span>
            </li>
          )}
          {points
            .filter((item) => !doneItems.includes(item))
            .map((item) => (
              <li
                key={item.label}
                aria-current={item === point ? "step" : undefined}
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
                        : "ring-1 ring-muted-foreground/60 ring-inset",
                  )}
                />
                <span
                  className={cn("min-w-0 flex-1", item.done && "line-through")}
                >
                  {item.label}
                </span>
                {item.link && item.done && (
                  <a
                    href={item.link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(INLINE_LINK, "shrink-0")}
                  >
                    Open again
                  </a>
                )}
                {/* Next to the thing it shows: the same highlight as a click
                    on the step's row, which gives the focus back here. */}
                {item === point && (
                  <button
                    type="button"
                    disabled={!guide.targetFound}
                    aria-pressed={guide.showing}
                    onClick={(event) => {
                      if (guide.showing) return guide.endShowing();
                      onAction?.();
                      guide.showWhere(event.currentTarget);
                    }}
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
            {/* Easy to miss on GitHub's form, and without it every push is
                refused. */}
            <li>
              <Callout variant="warning" className="text-xs">
                <strong className="font-medium">
                  Tick Allow write access.
                </strong>{" "}
                Without it, OpenPrime cannot send your code to the repository.
              </Callout>
            </li>
            <li>Click Add key.</li>
          </ol>
        </div>
      )}
      {hint && <p className="text-xs font-medium text-foreground">{hint}</p>}
      {actions && (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      )}
      {step === "repo" && (
        <RepoAddressForm
          onSave={(address) => {
            onAction?.();
            guide.saveRepoUrl(address);
          }}
        />
      )}
    </div>
  );
}
