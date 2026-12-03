import { useLocation } from "react-router";
import { useOnboarding } from "../../contexts/OnboardingContext";
import {
  STEPS,
  awsPoints,
  pushPoint,
  whereHint,
  wizardPoints,
} from "./guideSteps";

export const WIZARD_CREATE = "/environments/create";

const detailIdOf = (pathname) => {
  const id = pathname.match(/^\/environments\/([^/]+)\/?$/)?.[1];
  return id && id !== "create" ? id : null;
};

const NONE = {
  onWizard: false,
  detailEnv: null,
  points: null,
  point: null,
  doneItems: [],
  hint: null,
  description: null,
};

/**
 * What the current step of the setup guide asks for on this page: its points
 * (the AWS dialog's three parts, the wizard's fields, Push to git or Edit on
 * the detail page), the first one not done yet (`point`, what the spotlight
 * rings), the finished ones that share one line (`doneItems`), the wizard's
 * "go back" hint and the step's description (in the wizard, which part the
 * user is in). Shared by GuideHost, the sidebar card and GuideStepBody, so
 * they always agree.
 */
export function useGuidePoints() {
  const guide = useOnboarding();
  const { pathname } = useLocation();
  const current = guide?.current ?? null;
  if (!guide || !current) return NONE;

  const onWizard = Boolean(pathname === WIZARD_CREATE && guide.wizard);
  const detailId = detailIdOf(pathname);
  const detailEnv = detailId
    ? guide.environments.find((env) => String(env.id) === detailId) || null
    : null;

  let points = null;
  if (current === "aws" && guide.awsProgress) {
    points = awsPoints(guide.awsProgress);
  } else if (current === "environment" && onWizard) {
    points = wizardPoints(guide.wizard);
  } else if (current === "push" && detailEnv) {
    points = [pushPoint(detailEnv)];
  }
  const point = points?.find((item) => !item.done) ?? null;
  // Finished sub-steps share one line, except one whose page can be opened
  // again (the deploy keys link).
  const doneItems = (points || []).filter((item) => item.done && !item.link);

  return {
    onWizard,
    detailEnv,
    points,
    point,
    doneItems,
    hint: onWizard ? whereHint(point, guide.wizard) : null,
    description:
      current === "environment" && onWizard
        ? `One form in ${guide.wizard.partCount} parts. You are in part ${guide.wizard.part}: ${guide.wizard.partTitle}.`
        : STEPS[current].description,
  };
}
