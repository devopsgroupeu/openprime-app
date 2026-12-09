import { useId } from "react";
import { Link } from "react-router";
import { Check, CircleCheck, ExternalLink, Lock, MapPin } from "lucide-react";
import { Callout } from "@/components/shared/callout";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useOnboarding } from "../../contexts/OnboardingContext";
import {
  STEPS,
  STEP_ORDER,
  blockedBy,
  lockedHint,
  stepPreview,
  stepStatus,
} from "./guideSteps";
import { useGuidePoints } from "./useGuidePoints";
import { useGuideTour } from "./useGuideTour";

// The inline link of the wizard (SshKeyTabs, BasicConfigStep).
const INLINE_LINK =
  "rounded-sm text-foreground underline underline-offset-2 outline-none hover:text-foreground/80 focus-visible:ring-2 focus-visible:ring-ring";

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
 * which runs the same click as the step's row (useGuideTour). A done step shows its doneText and where it is now
 * (`found`); a locked step (after the current one) its description and note
 * and a callout "Do step N first" with "Go to step N", the current step's
 * click (secondary: the current step's row, open on the same page, has the
 * primary).
 *
 * `onAction` runs before anything that takes the user elsewhere (a tour,
 * another page, a dialog) and may return the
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
    // Where it is now: Settings, and for the environment steps the page of
    // the environment they follow.
    const envPage =
      ["environment", "push"].includes(step) && guide.focus
        ? `/environments/${guide.focus.id}`
        : null;
    return (
      <div className="flex flex-col gap-2.5 text-sm">
        <p className="text-muted-foreground">{STEPS[step].description}</p>
        <p className="flex items-center gap-1.5 font-medium">
          <CircleCheck className="size-4 shrink-0 text-primary" aria-hidden />
          {STEPS[step].doneText}
        </p>
        <PlaceLine text={found.text} to={envPage ?? found.to} />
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

  // One primary per row, named after the action: the row's click. Not on a
  // page that already hosts the step (the wizard, the environment's page).
  const primary = (
    <Button type="button" onClick={run(step)}>
      {actionLabel}
    </Button>
  );
  const actions = {
    aws: !guide.awsProgress && primary,
    github: primary,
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

  // What the user then does there, before they go.
  const preview = points
    ? []
    : stepPreview(step, { pushTarget: guide.pushTarget });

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
    </div>
  );
}
