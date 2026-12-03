import { useCallback, useEffect, useRef } from "react";
import { useOnboarding } from "../../contexts/OnboardingContext";
import { useToast } from "../../contexts/ToastContext";
import authService from "../../services/authService";
import CloudCredentialModal from "../modals/CloudCredentialModal";
import DeployGuideDialog from "./DeployGuideDialog";
import GuideSpotlight from "./GuideSpotlight";
import { STEPS, STEP_ORDER, repoUrlOf } from "./guideSteps";
import { useGuidePoints } from "./useGuidePoints";

/**
 * The setup guide's parts that exist once per screen, mounted in the shell
 * (AppLayout) while the guide runs: the spotlight on the current point, the
 * AWS connect dialog of "Connect AWS" and the deploy guide of "Show me how".
 * The sidebar card, the step popovers and the Get started page open them
 * through the onboarding context. It also notices a step ticking: the card
 * says so for a moment (justDone), and the last one ends the guide with a
 * toast. Renders nothing without an OnboardingProvider.
 */
const GuideHost = () => {
  const guide = useOnboarding();
  const toast = useToast();
  const { point } = useGuidePoints();
  const previous = useRef(undefined);
  const ready = Boolean(guide?.ready);
  const current = guide?.current ?? null;
  const setShowing = guide?.setShowing;
  const setJustDone = guide?.setJustDone;
  const closeShowing = useCallback(() => setShowing?.(false), [setShowing]);
  // The toast API is a new object on every render; an effect depending on it
  // would re-run and cancel its own timer.
  const toastRef = useRef(toast);
  toastRef.current = toast;

  // A step just ticked: say so in the card for a moment, so the user sees
  // their action counted before the next step takes its place.
  useEffect(() => {
    if (!ready) return undefined;
    const before = previous.current;
    previous.current = current;
    if (before === undefined || before === null || before === current) {
      return undefined;
    }
    if (current === null) {
      toastRef.current.success("Your first environment is set up.");
      return undefined;
    }
    if (STEP_ORDER.indexOf(current) < STEP_ORDER.indexOf(before)) {
      return undefined;
    }
    // Creating an environment with a repository ticks two steps at once; the
    // one right before the new current step is what the user just did.
    setJustDone(STEPS[STEP_ORDER[STEP_ORDER.indexOf(current) - 1]].doneText);
    const timer = setTimeout(() => setJustDone(null), 8000);
    return () => clearTimeout(timer);
  }, [ready, current, setJustDone]);

  if (!guide?.active) return null;

  const saveAwsCredential = async (credentialData) => {
    try {
      await authService.post("/cloud-credentials", credentialData);
      guide.rememberAwsKey(credentialData.credentials);
      guide.closeConnectAws();
      guide.refresh();
      toast.success("AWS account connected");
    } catch (error) {
      const message =
        error.data?.error || error.message || "Could not connect AWS";
      toast.error(message, { title: "AWS connection failed", duration: 7000 });
    }
  };

  return (
    <>
      <GuideSpotlight
        target={point?.target}
        quiet={guide.collapsed}
        showing={guide.showing}
        title={point?.label}
        text={point?.text}
        onClose={closeShowing}
        onFound={guide.setTargetFound}
      />

      <CloudCredentialModal
        provider="aws"
        isOpen={guide.connectingAws}
        onClose={guide.closeConnectAws}
        onSave={saveAwsCredential}
      />

      <DeployGuideDialog
        isOpen={guide.deployGuideOpen && current === "deploy"}
        repoUrl={repoUrlOf(guide.pushTarget) || guide.repoUrl}
        rememberedAwsKey={guide.connectedAwsKey}
        onClose={guide.closeDeployGuide}
        onDone={() => {
          guide.closeDeployGuide();
          guide.markDeployed();
        }}
      />
    </>
  );
};

export default GuideHost;
