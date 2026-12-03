import { useId, useRef, useState } from "react";
import { Link } from "react-router";
import { ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import GuideStepBody from "./GuideStepBody";
import { STEPS, STEP_ORDER } from "./guideSteps";

export const GET_STARTED = "/get-started";

/**
 * One step of the setup guide in a popover (Langdock's task card): "Step N of
 * 5", the step's title and GuideStepBody. `children` is the trigger (a row of
 * the sidebar card, the top bar entry). `withLink` adds "View all steps" to
 * the Get started page. `onLeave` runs after an action in the body closed the
 * popover (the sidebar card closes the mobile sheet with it). `sideOffset` is
 * the gap to the trigger (the sidebar card widens it to clear the sidebar).
 */
export default function GuideStepPopover({
  step,
  side = "right",
  align = "start",
  sideOffset = 12,
  withLink = false,
  onLeave,
  children,
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef(null);
  const closedByAction = useRef(false);
  const id = useId();
  const index = STEP_ORDER.indexOf(step);

  // An action in the body takes over (a dialog, another page, "Show me
  // where"): close, and put the focus back on the trigger at once, so a dialog
  // opening next returns it there when it closes.
  const leave = () => {
    closedByAction.current = true;
    trigger.current?.focus();
    setOpen(false);
    onLeave?.();
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild ref={trigger}>
        {children}
      </PopoverTrigger>
      <PopoverContent
        side={side}
        align={align}
        sideOffset={sideOffset}
        collisionPadding={16}
        aria-labelledby={`${id}-step ${id}-title`}
        onCloseAutoFocus={(event) => {
          if (closedByAction.current) {
            closedByAction.current = false;
            event.preventDefault();
          }
        }}
        className="flex max-h-(--radix-popover-content-available-height) w-80 max-w-[calc(100vw-2rem)] flex-col gap-3 overflow-y-auto text-sm"
      >
        <div className="flex flex-col items-start gap-1.5">
          <Badge id={`${id}-step`} variant="neutral" className="tabular-nums">
            Step {index + 1} of {STEP_ORDER.length}
          </Badge>
          <h2 id={`${id}-title`} className="text-md font-semibold">
            {STEPS[step].title}
          </h2>
        </div>
        <GuideStepBody step={step} onAction={leave} />
        {withLink ? (
          <Link
            to={GET_STARTED}
            onClick={leave}
            className="-mx-4 -mb-4 flex min-h-9 items-center justify-center gap-1 rounded-b-xl border-t text-xs text-muted-foreground transition-[color,background-color] duration-(--dur-fast) outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset max-md:min-h-11"
          >
            View all steps
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
