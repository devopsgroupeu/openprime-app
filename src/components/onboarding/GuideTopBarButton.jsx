import { useId, useRef, useState } from "react";
import { Link } from "react-router";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useSidebar } from "@/components/ui/sidebar";
import { TOUCH_HIT, cn } from "@/lib/utils";
import { useOnboarding } from "../../contexts/OnboardingContext";
import GuideStepList, { ProgressBar } from "./GuideStepList";
import { ProgressRing } from "./ProgressRing";
import { STEP_ORDER } from "./guideSteps";
import { GET_STARTED } from "./useGuidePoints";

// From a step row's right edge to the popover's: the list's px-1 and the
// popover's border, then 12 px like the sidebar card's explanations.
const LIST_OFFSET = 4 + 1 + 12;

/**
 * The setup guide's entry in the shell top bar while the sidebar, and with it
 * the guide's card, is hidden (offcanvas, or the mobile sheet): a small
 * progress ring and "Get started" (the ring alone below sm). It opens the
 * card's content below it: the progress, the five steps (GuideStepList, the
 * same rows, explanations and clicks) and "View all steps". A click on a row
 * closes the popover first and gives the focus to this button, where the
 * highlight or a dialog returns it.
 */
export default function GuideTopBarButton() {
  const guide = useOnboarding();
  const { isMobile } = useSidebar();
  const [open, setOpen] = useState(false);
  const trigger = useRef(null);
  const closedByRow = useRef(false);
  const id = useId();
  if (!guide?.active) return null;

  const total = STEP_ORDER.length;
  const percent = Math.round((guide.doneCount / total) * 100);
  const leave = () => {
    closedByRow.current = true;
    trigger.current?.focus();
    setOpen(false);
    return trigger.current;
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild ref={trigger}>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={`Get started, ${guide.doneCount} of ${total} done`}
          // Where the mobile sheet's step rows give the focus back.
          data-guide-entry=""
          className={cn(
            "data-[state=open]:bg-accent max-sm:size-7 max-sm:min-h-0 max-sm:px-0",
            TOUCH_HIT,
          )}
        >
          <ProgressRing done={guide.doneCount} size={18} count={false} />
          <span className="max-sm:hidden">Get started</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="start"
        sideOffset={8}
        collisionPadding={16}
        aria-labelledby={`${id}-title`}
        onCloseAutoFocus={(event) => {
          if (closedByRow.current) {
            closedByRow.current = false;
            event.preventDefault();
          }
        }}
        // A row's explanation is portalled beside the popover, not in it.
        onInteractOutside={(event) => {
          if (event.target?.closest?.('[data-slot="hover-card-content"]')) {
            event.preventDefault();
          }
        }}
        className="flex max-h-(--radix-popover-content-available-height) w-72 max-w-[calc(100vw-2rem)] flex-col overflow-y-auto p-0 text-sm"
      >
        <div className="flex flex-col gap-2.5 p-2.5">
          <div>
            <h2 id={`${id}-title`} className="font-semibold">
              Get started
            </h2>
            <p className="text-xs text-muted-foreground tabular-nums">
              {percent}% done
            </p>
          </div>
          <ProgressBar percent={percent} />
        </div>
        <GuideStepList
          tone="popover"
          side={isMobile ? "bottom" : "right"}
          sideOffset={isMobile ? 8 : LIST_OFFSET}
          onGo={leave}
          className="px-1 pb-1"
        />
        <Link
          to={GET_STARTED}
          onClick={leave}
          className="flex min-h-9 shrink-0 items-center justify-center gap-1 rounded-b-xl border-t text-xs text-muted-foreground transition-[color,background-color] duration-(--dur-fast) outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset max-md:min-h-11"
        >
          View all steps
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </PopoverContent>
    </Popover>
  );
}
