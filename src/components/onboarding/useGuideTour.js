import { useLocation, useNavigate } from "react-router";
import { guardedNavigate } from "@/components/shared/save-bar";
import { startConnect } from "../../services/githubService";
import { useOnboarding } from "../../contexts/OnboardingContext";
import { useToast } from "../../contexts/ToastContext";
import { serverMessage } from "@/lib/describe-error";
import { STEP_ORDER, stepStatus } from "./guideSteps";
import {
  GET_STARTED,
  SETTINGS_CREDENTIALS,
  WIZARD_CREATE,
} from "./useGuidePoints";

/**
 * What a click on a step of the setup guide does (Langdock's tour): it takes
 * the user where the current step is done and starts the highlight there,
 * the same one as "Show me where" (showWhere in OnboardingContext, drawn by
 * GuideHost). Connect AWS leads to Settings, Cloud credentials and shows Add
 * credentials, whose dialog connects the account, so the user also learns
 * where AWS accounts live. GitHub leaves for GitHub's authorization and comes
 * back to the Get started page, the environment leads to the wizard, the push
 * to the environment followed; the deployment opens its dialog. The guide is
 * done in order: a done step, and a step after the current one (locked, see stepStatus), open
 * the Get started page on it instead, without a highlight. `from` gets the
 * focus back when the highlight or the dialog ends.
 */
export function useGuideTour() {
  const guide = useOnboarding();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const toast = useToast();

  return (step, from) => {
    if (!guide?.ready || !STEP_ORDER.includes(step)) return;
    // Through the dirty-form guard, like the palette, so the highlight only
    // starts once the user has left. The same path replaces its entry
    // instead of stacking a copy. Never with Settings' addCredential state:
    // the user opens the dialog with the button the tour shows.
    const go = (to, state, show = true) =>
      guardedNavigate(() => {
        navigate(to, { state, replace: to === pathname });
        if (show) guide.showWhere(from, to);
      }, to);
    const page = () => go(GET_STARTED, { step }, false);

    if (stepStatus(guide.steps, step) !== "current") return page();
    if (step === "aws") return go(SETTINGS_CREDENTIALS);
    // GitHub's own pages, back to the Get started page afterwards.
    if (step === "github") {
      return startConnect(GET_STARTED).catch((error) => {
        toast?.error(`Couldn't open GitHub. ${serverMessage(error)}`);
        page();
      });
    }
    if (step === "environment") return go(WIZARD_CREATE);
    if (step === "push") {
      return guide.pushTarget
        ? go(`/environments/${guide.pushTarget.id}`)
        : page();
    }
    return guide.openDeployGuide(from);
  };
}
