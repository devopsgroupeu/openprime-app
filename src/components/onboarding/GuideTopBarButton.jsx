import { Button } from "@/components/ui/button";
import { TOUCH_HIT, cn } from "@/lib/utils";
import { useOnboarding } from "../../contexts/OnboardingContext";
import GuideStepPopover from "./GuideStepPopover";
import { ProgressRing } from "./ProgressRing";
import { STEP_ORDER } from "./guideSteps";

/**
 * The setup guide's entry in the shell top bar while the sidebar, and with it
 * the guide's card, is hidden (offcanvas, or the mobile sheet): a small
 * progress ring and "Get started" (the ring alone below sm). It opens the
 * current step's popover below it, with "View all steps".
 */
export default function GuideTopBarButton() {
  const guide = useOnboarding();
  if (!guide?.active) return null;

  return (
    <GuideStepPopover step={guide.current} side="bottom" withLink>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={`Get started, ${guide.doneCount} of ${STEP_ORDER.length} done`}
        className={cn(
          "data-[state=open]:bg-accent max-sm:size-7 max-sm:min-h-0 max-sm:px-0",
          TOUCH_HIT,
        )}
      >
        <ProgressRing done={guide.doneCount} size={18} count={false} />
        <span className="max-sm:hidden">Get started</span>
      </Button>
    </GuideStepPopover>
  );
}
