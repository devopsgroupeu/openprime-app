import { Link } from "react-router";
import { Layers } from "lucide-react";
import { EmptyState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useOnboarding } from "../../contexts/OnboardingContext";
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

/**
 * The Environments page's first-run state while the setup guide runs: the
 * first-run EmptyState (dashed box, tile, title, one sentence) with the five
 * steps as a compact checklist in it (the sidebar card's markers: done, the
 * current step in the primary on a highlighted row, locked), "Step N of 5",
 * the primary "Start step N: <start>", which runs the current step's click
 * (useGuideTour, the same as its row), and "View all steps". The checklist
 * is read only: the one action is the button. A locked row tells screen
 * readers which step comes first (its lock is not named). Renders nothing
 * while the guide is not active.
 */
export default function GuideSetupPanel() {
  const guide = useOnboarding();
  const tour = useGuideTour();
  const first = guide?.active ? blockedBy(guide.steps) : null;
  if (!first) return null;

  return (
    <EmptyState
      icon={Layers}
      title="Set up your first environment"
      description="Five short steps take you from here to infrastructure running in your AWS account."
      action={
        <>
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
        </>
      }
    >
      <div className="w-full max-w-xs text-left">
        <p className="px-2 pb-1.5 text-xs text-muted-foreground tabular-nums">
          Step {first.number} of {STEP_ORDER.length}
        </p>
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
    </EmptyState>
  );
}
