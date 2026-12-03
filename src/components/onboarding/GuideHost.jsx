import { useCallback, useEffect, useRef } from "react";
import { useLocation } from "react-router";
import { useSidebar } from "@/components/ui/sidebar";
import { useOnboarding } from "../../contexts/OnboardingContext";
import { useToast } from "../../contexts/ToastContext";
import authService from "../../services/authService";
import CloudCredentialModal from "../modals/CloudCredentialModal";
import DeployGuideDialog from "./DeployGuideDialog";
import GuideSpotlight from "./GuideSpotlight";
import { STEPS, STEP_ORDER, repoUrlOf, whereHint } from "./guideSteps";
import { REPO_TARGET, useGuidePoints } from "./useGuidePoints";

// How long a click on a step may take to reach a page that has its points
// (the wizard loading its draft) before the highlight gives up.
const GIVE_UP = 5000;

/**
 * The setup guide's parts that exist once per screen, mounted in the shell
 * (AppLayout) while the guide runs: the spotlight on the current point, the
 * AWS connect dialog of "Connect AWS" and the deploy guide of "Show me how".
 * The sidebar card, the top bar entry and the Get started page open them
 * through the onboarding context. It also notices a step ticking: the card
 * says so for a moment (justDone), announced from here on every screen (the
 * card is not on screen while collapsed or below md), and the last one ends
 * the guide with a toast. Renders nothing without an OnboardingProvider.
 *
 * The highlight (showWhere, from a step row or "Show me where") starts on
 * the step's current point once this page has it and stays on that point
 * while the user works there (a point that ticks shows a check, it does not
 * jump away); Next moves it on. Leaving the page ends it. Without a
 * highlight, the current point keeps a passive ring while the guide's card is
 * on screen (the sidebar shown, the card expanded).
 */
const GuideHost = () => {
  const guide = useOnboarding();
  const toast = useToast();
  const { pathname } = useLocation();
  const { state: sidebarState, isMobile } = useSidebar();
  const { point, tourPoints } = useGuidePoints();
  const previous = useRef(undefined);
  const shownPath = useRef(null);
  const ready = Boolean(guide?.ready);
  const current = guide?.current ?? null;
  const showing = Boolean(guide?.showing);
  const shownLabel = guide?.shownPoint ?? null;
  const showOn = guide?.showOn ?? null;
  const setShownPoint = guide?.setShownPoint;
  const endShowing = guide?.endShowing;
  const setJustDone = guide?.setJustDone;
  const setWizard = guide?.setWizard;
  // The toast API is a new object on every render; an effect depending on it
  // would re-run and cancel its own timer.
  const toastRef = useRef(toast);
  toastRef.current = toast;

  const shown = shownLabel
    ? (tourPoints?.find((item) => item.label === shownLabel) ?? null)
    : null;
  const first =
    tourPoints?.find((item) => !item.done) ?? tourPoints?.[0] ?? null;
  const lost = Boolean(shownLabel && !shown);

  // Start on the step's current point once the page a click leads to is on
  // screen and has the step's points (the wizard may load its draft first).
  const arrived = !showOn || showOn === pathname;
  useEffect(() => {
    if (showing && !shownLabel && first && arrived) setShownPoint(first.label);
  }, [showing, shownLabel, first, arrived, setShownPoint]);

  // The highlight belongs to the page it is shown on: leaving it, or its
  // point going away, ends it. A click that never reaches such a page (a
  // navigation that did not happen) gives up.
  useEffect(() => {
    if (!showing || !shownLabel) {
      // A new start (another row while one is shown) pins afresh.
      shownPath.current = null;
      if (!showing) return undefined;
      const timer = setTimeout(() => endShowing(), GIVE_UP);
      return () => clearTimeout(timer);
    }
    if (shownPath.current === null) shownPath.current = pathname;
    if (lost || shownPath.current !== pathname) endShowing();
    return undefined;
  }, [showing, shownLabel, lost, pathname, endShowing]);

  // The guide cannot see GitHub; opening the deploy keys page counts as done.
  const markDeployKeysOpened = useCallback(
    () => setWizard?.((prev) => prev && { ...prev, deployKeysOpened: true }),
    [setWizard],
  );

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

  // What Next does: the following point not done yet, when it is on this
  // page. A point in another part of the wizard cannot be ringed: the card
  // says where it is (main's whereHint) and ends there with Got it.
  const hintFor = (item) => (item ? whereHint(item, guide.wizard) : null);
  const index = shown ? tourPoints.indexOf(shown) : -1;
  const next =
    index >= 0
      ? (tourPoints.slice(index + 1).find((item) => !item.done) ?? null)
      : null;
  const nextHere = Boolean(next && !hintFor(next));
  const shownHint = hintFor(shown);
  const text =
    (shown && !shown.done && shownHint) ||
    (shown?.done && hintFor(next)) ||
    shown?.text;

  // A point with a page to open has it in the card: GitHub's new repository
  // page for step 2, the repository's deploy keys page in the wizard.
  const action = shown?.link
    ? shown.target === REPO_TARGET
      ? { href: shown.link.href, label: shown.link.label }
      : {
          href: shown.link.href,
          title: shown.link.label,
          label: shown.done ? "Open again" : "Open deploy keys",
          onClick: markDeployKeysOpened,
        }
    : null;

  return (
    <>
      {/* Always mounted while the guide runs, so a tick is read out. */}
      <p role="status" className="sr-only">
        {guide.justDone
          ? `${guide.justDone} Next step: ${STEPS[current].title}.`
          : ""}
      </p>

      <GuideSpotlight
        target={showing ? shown?.target : point?.target}
        quiet={guide.collapsed || isMobile || sidebarState === "collapsed"}
        showing={Boolean(showing && shown)}
        anchorless={Boolean(shownHint)}
        title={shown?.label}
        text={text}
        note={shown?.note}
        done={Boolean(shown?.done)}
        action={action}
        nextLabel={nextHere ? "Next" : "Got it"}
        onNext={() => (nextHere ? setShownPoint(next.label) : endShowing(true))}
        onClose={endShowing}
        onFound={guide.setTargetFound}
      />

      <CloudCredentialModal
        provider="aws"
        isOpen={guide.connectingAws}
        onClose={guide.closeConnectAws}
        onSave={saveAwsCredential}
        onCloseAutoFocus={guide.returnDialogFocus}
      />

      <DeployGuideDialog
        isOpen={guide.deployGuideOpen && current === "deploy"}
        repoUrl={repoUrlOf(guide.pushTarget) || guide.repoUrl}
        rememberedAwsKey={guide.connectedAwsKey}
        onClose={guide.closeDeployGuide}
        onCloseAutoFocus={guide.returnDialogFocus}
        onDone={() => {
          guide.closeDeployGuide();
          guide.markDeployed();
        }}
      />
    </>
  );
};

export default GuideHost;
