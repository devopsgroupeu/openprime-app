import { useId } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useOnboarding } from "../../contexts/OnboardingContext";
import { ProgressRing } from "./ProgressRing";
import { StepIcon } from "./StepIcon";
import {
  STEPS,
  STEP_ORDER,
  blockedBy,
  lockedHint,
  stepStatus,
} from "./guideSteps";
import { GET_STARTED } from "./useGuidePoints";
import { useGuideTour } from "./useGuideTour";

// The Get started page's card (GetStartedPage CARD).
const CARD = "overflow-hidden rounded-xl bg-card ring-1 ring-border ring-inset";

/**
 * The Environments page's setup panel while the setup guide runs and there
 * is no environment, under the first-run EmptyState: a card headed like the
 * sidebar's ("Get started", "N% done" with the page's small ring), then side
 * by side from a 42 rem wide card (stacked below): "Step N of 5", "Set up
 * your first environment", one sentence and the actions, the primary "Start
 * step N: <start>", which runs the current step's click (useGuideTour, the
 * same as its row), and "View all steps"; and the five steps as a compact
 * checklist (the sidebar card's markers: done, the current step on a
 * highlighted row, locked). The checklist is read only: the one action is
 * the button. A locked row tells screen readers which step comes first (its
 * lock is not named). Renders nothing while the guide is not active.
 */
export default function GuideSetupPanel() {
  const guide = useOnboarding();
  const tour = useGuideTour();
  const id = useId();
  const first = guide?.active ? blockedBy(guide.steps) : null;
  if (!first) return null;
  const total = STEP_ORDER.length;
  const percent = Math.round((guide.doneCount / total) * 100);

  return (
    <section
      aria-labelledby={`${id}-title`}
      data-slot="setup-panel"
      className={cn(CARD, "@container")}
    >
      <div className="flex items-center gap-2 border-b px-3.5 py-3">
        {/* The sidebar card's name; the card is named by its heading, as
            the sidebar card is a region "Get started" already. */}
        <p className="text-md font-semibold">Get started</p>
        <span className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
          {percent}% done
          <ProgressRing done={guide.doneCount} size={16} count={false} />
        </span>
      </div>
      <div className="grid gap-5 p-3.5 @[42rem]:grid-cols-2 @[42rem]:gap-8 @[42rem]:p-5">
        <div className="flex flex-col items-start gap-1">
          <p className="text-xs text-muted-foreground tabular-nums">
            Step {first.number} of {total}
          </p>
          <h2 id={`${id}-title`} className="text-base font-medium">
            Set up your first environment
          </h2>
          <p className="max-w-sm text-sm text-pretty text-muted-foreground">
            Five short steps take you from here to infrastructure running in
            your AWS account.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              onClick={(event) => tour(first.id, event.currentTarget)}
            >
              Start step {first.number}: {STEPS[first.id].start}
            </Button>
            <Button size="sm" variant="secondary" asChild>
              <Link to={GET_STARTED}>View all steps</Link>
            </Button>
          </div>
        </div>
        <ol aria-label="Setup steps" className="flex flex-col gap-px">
          {STEP_ORDER.map((step) => {
            const state = stepStatus(guide.steps, step);
            const current = state === "current";
            return (
              <li
                key={step}
                aria-current={current ? "step" : undefined}
                className={cn(
                  "flex min-h-7 items-center gap-2 rounded-lg px-2 py-1 text-sm",
                  current
                    ? "bg-accent font-medium text-foreground"
                    : "text-muted-foreground",
                )}
              >
                {/* The space keeps "Done" and the title two words. */}
                <StepIcon state={state} />{" "}
                <span
                  className={cn(
                    "min-w-0 flex-1",
                    state === "done" && "line-through",
                  )}
                >
                  {STEPS[step].title}
                </span>
                {state === "locked" ? (
                  <span className="sr-only"> {lockedHint(guide.steps)}</span>
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
