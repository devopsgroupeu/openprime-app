import { useLocation, useNavigate } from "react-router";
import { guardedNavigate } from "@/components/shared/save-bar";
import { useOnboarding } from "../../contexts/OnboardingContext";
import { STEP_ORDER } from "./guideSteps";
import { GET_STARTED, WIZARD_CREATE } from "./useGuidePoints";

/**
 * What a click on a step row of the setup guide does (Langdock's tour): it
 * takes the user where the step is done and, for the current step, starts
 * the highlight there, the same one as "Show me where" (showWhere in
 * OnboardingContext, drawn by GuideHost). Connect AWS and the deployment open
 * their dialogs instead. A done step opens the Get started page on it, and
 * so does a step whose place cannot be shown yet (the deployment before its
 * turn, the push without an environment). `from` gets the focus back when the
 * highlight or the dialog ends.
 */
export function useGuideTour() {
  const guide = useOnboarding();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  return (step, from) => {
    const index = STEP_ORDER.indexOf(step);
    if (!guide?.ready || index < 0) return;
    const current = step === guide.current;
    // Through the dirty-form guard, like the palette, so the highlight only
    // starts once the user has left. The same path replaces its entry
    // instead of stacking a copy.
    const go = (to, state, show = current) =>
      guardedNavigate(() => {
        navigate(to, { state, replace: to === pathname });
        if (show) guide.showWhere(from, to);
      }, to);
    const page = () => go(GET_STARTED, { step }, false);

    if (guide.steps[index].done) return page();
    if (step === "aws") return guide.connectAws(from);
    if (step === "repo") return go(GET_STARTED, { step });
    if (step === "environment") return go(WIZARD_CREATE);
    if (step === "push") {
      return guide.pushTarget
        ? go(`/environments/${guide.pushTarget.id}`)
        : page();
    }
    return current ? guide.openDeployGuide(from) : page();
  };
}
