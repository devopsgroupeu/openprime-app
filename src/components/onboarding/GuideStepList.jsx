import { useId, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card";
import { cn } from "@/lib/utils";
import { useOnboarding } from "../../contexts/OnboardingContext";
import { StepIcon } from "./StepIcon";
import { STEPS, STEP_ORDER } from "./guideSteps";
import { useGuidePoints } from "./useGuidePoints";
import { useGuideTour } from "./useGuideTour";

// A sidebar row (AppSidebar ROW): 28 px, 8 px radius, 13 px at 80 %; the
// current step's row grows by its point line. In the sidebar card in
// sidebar tokens, in the top bar's popover in popover tokens. `muted` (the
// point line, done titles) stays AA on the row's highlight: on
// --sidebar-accent that is the sidebar's 70 % foreground, as its labels.
const ROW =
  "flex min-h-7 w-full items-center gap-1.5 rounded-lg px-1.5 py-1 text-left outline-none transition-[background-color] duration-(--dur-fast) focus-visible:ring-2 max-md:min-h-11";
const TONES = {
  sidebar: {
    row: "text-sidebar-foreground/80 hover:bg-sidebar-accent focus-visible:ring-sidebar-ring data-[state=open]:bg-sidebar-accent",
    current: "bg-sidebar-accent font-medium text-sidebar-foreground",
    muted: "text-sidebar-foreground/70",
  },
  popover: {
    row: "text-popover-foreground/80 hover:bg-accent focus-visible:ring-ring data-[state=open]:bg-accent",
    current: "bg-accent font-medium text-popover-foreground",
    muted: "text-muted-foreground",
  },
};

// Keyboard focus opens a row's explanation. The focus of a click or a tap
// does not, nor does focus given back by a dialog or the highlight closing:
// the user did not move to the row, and nothing would dismiss the card.
const opensOnFocus = (event) => {
  const row = event.currentTarget;
  const from = event.relatedTarget;
  const overlay = from?.closest?.('[role="dialog"]');
  if (!from || (overlay && !overlay.contains(row))) return false;
  try {
    return row.matches(":focus-visible");
  } catch {
    return true;
  }
};

/** The guide's progress bar: track `bg-border`, fill `bg-primary`. */
export function ProgressBar({ percent }) {
  return (
    <span
      aria-hidden
      className="block h-1.5 w-full overflow-hidden rounded-full bg-border"
    >
      <span
        className="block h-full rounded-full bg-primary"
        style={{ width: `${percent}%` }}
      />
    </span>
  );
}

function StepRow({
  step,
  index,
  description,
  hint,
  pointLabel,
  tone,
  side,
  sideOffset,
  onGo,
}) {
  const guide = useOnboarding();
  const tour = useGuideTour();
  const id = useId();
  const [open, setOpen] = useState(false);
  // After a click the explanation stays shut until the pointer or the focus
  // leaves the row: the click has taken the user elsewhere.
  const clicked = useRef(false);
  const done = guide.steps[index].done;
  const current = step === guide.current;
  const { note } = STEPS[step];
  const leave = () => {
    clicked.current = false;
  };

  return (
    <li>
      <HoverCard
        open={open}
        onOpenChange={(next) => setOpen(next && !clicked.current)}
        openDelay={300}
        // Radix's default: time to move the pointer across the gap onto the
        // card (it has no grace area), so it can be hovered (WCAG 1.4.13).
        closeDelay={300}
      >
        <HoverCardTrigger asChild>
          <button
            type="button"
            aria-current={current ? "step" : undefined}
            aria-describedby={`${id}-description`}
            onFocus={(event) => {
              if (!opensOnFocus(event)) event.preventDefault();
            }}
            onBlur={leave}
            onPointerLeave={leave}
            onClick={(event) => {
              clicked.current = true;
              setOpen(false);
              // The element the focus comes back to: this row, or the top
              // bar's entry when the row goes away with its popover. A
              // dialog opened next returns the focus there too.
              const from = onGo?.() ?? event.currentTarget;
              from.focus();
              tour(step, from);
            }}
            className={cn(ROW, TONES[tone].row, current && TONES[tone].current)}
          >
            {/* The space keeps "Done" and the title two words in the
                row's name; the flex row does not render it. */}
            <StepIcon done={done} />{" "}
            <span className="min-w-0 flex-1">
              <span
                className={cn(
                  "block truncate",
                  done && `${TONES[tone].muted} line-through`,
                )}
              >
                {STEPS[step].title}
              </span>
              {pointLabel ? (
                <span
                  className={cn(
                    "block truncate text-xs font-normal",
                    TONES[tone].muted,
                  )}
                >
                  {pointLabel}
                </span>
              ) : null}
            </span>
          </button>
        </HoverCardTrigger>
        <HoverCardContent
          side={side}
          align="center"
          sideOffset={sideOffset}
          collisionPadding={16}
          className="flex w-72 max-w-[calc(100vw-2rem)] flex-col items-start gap-1.5 text-sm"
        >
          <Badge variant="neutral" className="tabular-nums">
            Step {index + 1} of {STEP_ORDER.length}
          </Badge>
          <p className="font-semibold">{STEPS[step].title}</p>
          <p className="text-muted-foreground">{description}</p>
          {hint ? <p className="text-xs font-medium">{hint}</p> : null}
          {note ? (
            <p className="text-xs text-muted-foreground">{note}</p>
          ) : null}
        </HoverCardContent>
      </HoverCard>
      {/* What the card says, for screen readers without it. */}
      <span id={`${id}-description`} hidden>
        {[description, hint, note].filter(Boolean).join(" ")}
      </span>
    </li>
  );
}

/**
 * The five steps of the setup guide as rows (the sidebar card, the top bar's
 * popover). Hovering or focusing a row explains its step in a card beside it
 * (Langdock's): "Step N of 5", the title, the description and the note; for
 * the current step on its page the wizard's part and "go back" hint. A click
 * takes the user to the step and starts the highlight there (useGuideTour).
 * The current row shows its current point on this page under the title.
 * `onGo` runs before a click goes on (closing the mobile sheet or the
 * popover) and may return the element the focus comes back to.
 */
export default function GuideStepList({
  id,
  tone = "sidebar",
  side = "right",
  sideOffset = 12,
  onGo,
  className,
}) {
  const guide = useOnboarding();
  const { point, description, hint } = useGuidePoints();
  if (!guide?.ready) return null;

  return (
    <ol id={id} className={cn("flex flex-col gap-px", className)}>
      {STEP_ORDER.map((step, index) => {
        const current = step === guide.current;
        return (
          <StepRow
            key={step}
            step={step}
            index={index}
            description={current ? description : STEPS[step].description}
            hint={current ? hint : null}
            pointLabel={current ? point?.label : null}
            tone={tone}
            side={side}
            sideOffset={sideOffset}
            onGo={onGo}
          />
        );
      })}
    </ol>
  );
}
