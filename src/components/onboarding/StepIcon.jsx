import { Check, CircleDashed } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A setup guide step's marker (Langdock's): done is a filled primary circle
 * with a check, named "Done"; to do is a muted dashed circle. 16 px in the
 * sidebar card, `size="md"` (20 px) on the Get started page.
 */
export function StepIcon({ done, size = "sm" }) {
  const md = size === "md";
  return done ? (
    <span
      role="img"
      aria-label="Done"
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground",
        md ? "size-5" : "size-4",
      )}
    >
      <Check
        className={md ? "size-3.5" : "size-3"}
        strokeWidth={3}
        aria-hidden
      />
    </span>
  ) : (
    <CircleDashed
      className={cn("shrink-0 text-muted-foreground", md ? "size-5" : "size-4")}
      aria-hidden
    />
  );
}
