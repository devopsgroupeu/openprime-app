import { useId, useRef, useState } from "react";
import { Lock, MapPin } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card";
import { cn } from "@/lib/utils";
import { useOnboarding } from "../../contexts/OnboardingContext";
import { StepIcon } from "./StepIcon";
import { STEPS, STEP_ORDER, lockedHint, stepStatus } from "./guideSteps";
import { useGuidePoints } from "./useGuidePoints";
import { useGuideTour } from "./useGuideTour";

// A sidebar row (AppSidebar ROW): 28 px, 8 px radius, 13 px at 80 %; the
// current step's row grows by its point line. In the sidebar card in
// sidebar tokens, in the top bar's popover in popover tokens. `muted` (the
// point line, done and locked titles) stays AA on the row's highlight: on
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
  const status = stepStatus(guide.steps, step);
  const current = status === "current";
  const { note } = STEPS[step];
  // A step after the current one says which step it waits for, last in its
  // explanation and in the row's description.
  const waits = status === "locked" ? lockedHint(guide.steps) : null;
  // The current step says where it is done, a done step where it is now
  // (the Get started page's lines), so the user learns the place for later.
  // Shown only: the row's description stays the step's words.
  const place =
    status === "current"
      ? STEPS[step].where.text
      : status === "done" && (step !== "repo" || guide.repoUrl)
        ? [STEPS[step].found.text, step === "repo" ? guide.repoUrl : null]
            .filter(Boolean)
            .join(" ")
        : null;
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
            <StepIcon state={status} />{" "}
            <span className="min-w-0 flex-1">
              <span
                className={cn(
                  "block truncate",
                  status === "done" && `${TONES[tone].muted} line-through`,
                  status === "locked" && TONES[tone].muted,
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
          {/* Outline: foreground text on the popover, AA in both themes
              (a muted pill vanishes on the dark popover). */}
          <Badge variant="outline" className="tabular-nums">
            Step {index + 1} of {STEP_ORDER.length}
          </Badge>
          <p className="font-semibold">{STEPS[step].title}</p>
          <p className="text-muted-foreground">{description}</p>
          {hint ? <p className="text-xs font-medium">{hint}</p> : null}
          {note ? (
            <p className="text-xs text-muted-foreground">{note}</p>
          ) : null}
          {place ? (
            <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
              <MapPin className="mt-px size-3.5 shrink-0" aria-hidden />
              <span className="min-w-0 wrap-anywhere">{place}</span>
            </p>
          ) : null}
          {waits ? (
            <p className="flex items-start gap-1.5 text-xs font-medium">
              <Lock
                className="mt-px size-3.5 shrink-0 text-muted-foreground"
                aria-hidden
              />
              {waits}
            </p>
          ) : null}
        </HoverCardContent>
      </HoverCard>
      {/* What the card says, for screen readers without it (all but the
          place line, which the Get started page's rows carry too). */}
      <span id={`${id}-description`} hidden>
        {[description, hint, note, waits].filter(Boolean).join(" ")}
      </span>
    </li>
  );
}

/**
 * The five steps of the setup guide as rows (the sidebar card, the top bar's
 * popover). Hovering or focusing a row explains its step in a card beside it
 * (Langdock's): "Step N of 5", the title, the description and the note; for
 * the current step on its page the wizard's part and "go back" hint; last,
 * for the current step where it is done, for a done step where it is now,
 * for a locked step (after the current one) "Do step N first: <title>.". A
 * click takes the user to the step and starts the highlight there
 * (useGuideTour; a locked or done step opens the Get started page on it).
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
