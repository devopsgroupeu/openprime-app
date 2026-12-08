import { CircleCheck } from "lucide-react";
import { Callout } from "@/components/shared/callout";
import { Button } from "@/components/ui/button";
import { useOnboarding } from "../../contexts/OnboardingContext";
import { STEPS, blockedBy, stepStatus } from "./guideSteps";
import { useGuideTour } from "./useGuideTour";

/**
 * Step 1 of the setup guide ends on Settings, Cloud credentials. With the
 * sidebar hidden, or on a phone, nothing else there says what comes next: so
 * once AWS is connected and the guide runs, this callout says it ("AWS
 * account connected. Next: step N, <title>.") with a secondary "Continue
 * setup", which runs the current step's click (useGuideTour, the same as its
 * row). Secondary: the page's own primary is Add credentials. Renders
 * nothing otherwise.
 */
export default function GuideNextStep() {
  const guide = useOnboarding();
  const tour = useGuideTour();
  if (!guide?.active || stepStatus(guide.steps, "aws") !== "done") return null;
  const next = blockedBy(guide.steps);

  return (
    <Callout
      variant="neutral"
      icon={CircleCheck}
      action={
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={(event) => tour(next.id, event.currentTarget)}
        >
          Continue setup
        </Button>
      }
    >
      {STEPS.aws.doneText} Next: step {next.number}, {next.title}.
    </Callout>
  );
}
