import { useEffect, useId, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Check, CircleCheck, ExternalLink } from "lucide-react";
import { Callout } from "@/components/shared/callout";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useOnboarding } from "../../contexts/OnboardingContext";
import { normalizeRepoAddress } from "../../utils/repoAddress";
import { GITHUB_NEW_REPO_URL, STEPS, STEP_ORDER } from "./guideSteps";
import { REPO_TARGET, WIZARD_CREATE, useGuidePoints } from "./useGuidePoints";

// The inline link of the wizard (SshKeyTabs, BasicConfigStep).
const INLINE_LINK =
  "rounded-sm text-foreground underline underline-offset-2 outline-none hover:text-foreground/80 focus-visible:ring-2 focus-visible:ring-ring";

// Step 2's done state. OpenPrime cannot see a repository created on GitHub, so
// the step asks for the one thing the user needs next anyway: its address.
// Pasting it is "done", and the wizard fills it in later. The ids are per
// instance, so the form can show twice without sharing a label or an error;
// the highlight rings the field by its data-guide (one on screen: the Get
// started page's).
const RepoAddressForm = ({ onSave }) => {
  const id = `guide-repo-address-${useId()}`;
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
      <Button type="submit" disabled={!value.trim()}>
        Continue
      </Button>
    </form>
  );
};

/**
 * What to do for one step of the setup guide, on the Get started page (the
 * sidebar card and the top bar explain a step and show the way to it, see
 * GuideStepList). In main's order: the step's
 * description (in the wizard, which part the user is in), then for the
 * current step its points on this page with live ticks and "Show me where",
 * the deploy keys lines, the wizard's "go back" hint and the actions (one
 * primary per step, its forward action), then the step's note. A done step
 * shows its doneText; an upcoming step only says what it is about.
 *
 * `onAction` runs before anything that takes the user elsewhere (a dialog,
 * another page, "Show me where", the saved repository address), so the
 * container can put the focus on its row first.
 *
 * The dialogs and the spotlight are mounted once in the shell (GuideHost) and
 * opened through the onboarding context.
 */
export default function GuideStepBody({ step, onAction }) {
  const guide = useOnboarding();
  const navigate = useNavigate();
  const { onWizard, detailEnv, points, point, doneItems, hint, description } =
    useGuidePoints();
  const index = STEP_ORDER.indexOf(step);
  if (!guide?.ready || index < 0) return null;

  const done = guide.steps[index].done;
  const isCurrent = step === guide.current;
  const { note } = STEPS[step];

  if (done) {
    return (
      <div className="flex flex-col gap-2.5 text-sm">
        <p className="text-muted-foreground">{STEPS[step].description}</p>
        <p className="flex items-center gap-1.5 font-medium">
          <CircleCheck className="size-4 shrink-0 text-primary" aria-hidden />
          {STEPS[step].doneText}
        </p>
      </div>
    );
  }

  if (!isCurrent) {
    return (
      <div className="flex flex-col gap-2.5 text-sm text-muted-foreground">
        <p>{STEPS[step].description}</p>
        {note ? <p className="text-xs">{note}</p> : null}
      </div>
    );
  }

  const leave = (go) => () => {
    onAction?.();
    go();
  };
  // The guide cannot see GitHub; opening the deploy keys page counts as done.
  const markDeployKeysOpened = () =>
    guide.setWizard((prev) => prev && { ...prev, deployKeysOpened: true });

  // One primary per step: its forward action. Step 2's is the form's
  // Continue, so Open GitHub is secondary there.
  const actions = {
    aws: !guide.awsProgress && (
      <Button type="button" onClick={leave(guide.connectAws)}>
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
        <RepoAddressForm
          onSave={(address) => {
            onAction?.();
            guide.saveRepoUrl(address);
          }}
        />
      </>
    ),
    environment: !onWizard && (
      <Button type="button" onClick={leave(() => navigate(WIZARD_CREATE))}>
        Create environment
      </Button>
    ),
    push: !detailEnv && guide.pushTarget && (
      <Button
        type="button"
        onClick={leave(() => navigate(`/environments/${guide.pushTarget.id}`))}
      >
        Open environment
      </Button>
    ),
    deploy: (
      <>
        <Button type="button" onClick={leave(guide.openDeployGuide)}>
          Show me how
        </Button>
        <Button type="button" variant="ghost" onClick={guide.markDeployed}>
          Mark as done
        </Button>
      </>
    ),
  }[step];

  return (
    <div className="flex flex-col gap-2.5 text-sm">
      <p className="text-muted-foreground">{description}</p>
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
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}
