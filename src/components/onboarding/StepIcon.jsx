import { Check, CircleDashed, Lock } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A setup guide step's marker (Langdock's), by its `state` (stepStatus):
 * done is a filled primary circle with a check, named "Done"; the current
 * step a dashed circle in the primary (the one step to do now, like the
 * wizard's current step); a locked step, which waits for the current one, a
 * muted lock. The last two are unnamed: the row's title, `aria-current` and
 * its description say it. 16 px in the sidebar card, `size="md"` (20 px) on
 * the Get started page.
 */
export function StepIcon({ state, size = "sm" }) {
  const md = size === "md";
  const box = md ? "size-5" : "size-4";
  if (state === "done") {
    return (
      <span
        role="img"
        aria-label="Done"
        className={cn(
          "flex shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground",
          box,
        )}
      >
        <Check
          className={md ? "size-3.5" : "size-3"}
          strokeWidth={3}
          aria-hidden
        />
      </span>
    );
  }
  if (state === "locked") {
    // The lock is drawn smaller than the circles, so it reads at their
    // weight; its box keeps the row's alignment.
    return (
      <span
        aria-hidden
        className={cn("flex shrink-0 items-center justify-center", box)}
      >
        <Lock
          data-slot="step-locked"
          className={cn("text-muted-foreground", md ? "size-4" : "size-3.5")}
        />
      </span>
    );
  }
  return (
    <CircleDashed
      className={cn(
        "shrink-0",
        state === "current" ? "text-primary" : "text-muted-foreground",
        box,
      )}
      aria-hidden
    />
  );
}
