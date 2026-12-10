import { gitProviderOf } from "../../config/logos";
// What the setup guide says (OP-283). Written for someone without a technical
// background: one sentence per step and one button. Steps that happen inside
// OpenPrime are split into "points": one thing to do, the element it is done on
// (its data-guide name, which the highlight rings) and the sentence shown next
// to it. Pure functions, so the dock and its tests read the same table.

export const STEP_ORDER = ["aws", "github", "environment", "push", "deploy"];

// Two parts: the account is set up once (AWS, GitHub); the environment steps
// follow one environment at a time (OnboardingContext's `focus`), so they
// start again for every new environment.
export const ACCOUNT_STEPS = ["aws", "github"];
export const ENVIRONMENT_STEPS = ["environment", "push", "deploy"];

// Where AWS accounts are kept: step 1 is done there (Settings, Cloud
// credentials), so the user also knows where to find it later.
export const SETTINGS_CREDENTIALS = "/settings/cloud-credentials";

// For the Get started page and the Environments page's setup panel, all new
// fields: `where`, the place a step is done (a link when OpenPrime has a page
// for it); `action`, the label of its row's one primary button; `start`, the
// short action in the setup panel's "Start step N: <start>"; `found`, where
// it is once done (a link when OpenPrime has a page for it; step 4's goes to
// the environment that was pushed).
export const STEPS = {
  aws: {
    title: "Connect your AWS account",
    description:
      "OpenPrime needs access to your AWS account to build things in it. It takes one copy and paste.",
    doneText: "AWS account connected.",
    where: { text: "In Settings, Cloud credentials", to: SETTINGS_CREDENTIALS },
    action: "Connect AWS",
    start: "Connect AWS",
    found: {
      text: "You find it in Settings, Cloud credentials.",
      to: SETTINGS_CREDENTIALS,
    },
  },
  github: {
    title: "Connect your GitHub account",
    description:
      "Your infrastructure code lives in a GitHub repository. Connect GitHub once and choose which repositories OpenPrime may use.",
    doneText: "GitHub connected.",
    where: { text: "On GitHub, then back here" },
    action: "Connect GitHub",
    start: "Connect GitHub",
    found: {
      text: "Each environment's form picks or creates its repository.",
    },
  },
  environment: {
    title: "Describe your environment",
    description:
      "Pick what you need, for example a Kubernetes cluster and a database. The guide shows what matters in each part of the form.",
    doneText: "Environment created.",
    where: { text: "In Environments, New environment" },
    action: "Create environment",
    start: "Create environment",
    found: { text: "You find it in Environments.", to: "/environments" },
  },
  push: {
    title: "Send the code to your repository",
    description:
      "OpenPrime writes the infrastructure code and pushes it to your repository.",
    doneText: "Your code is in the repository.",
    where: { text: "On your environment's page, Push to git" },
    action: "Show me Push to git",
    start: "Push your code",
    found: { text: "Push to git is on your environment's page." },
  },
  deploy: {
    title: "Start the deployment",
    description:
      "Your repository's pipeline builds everything in your AWS account. You start it and approve it on GitHub; the guide links every page.",
    doneText: "Deployment started.",
    where: { text: "On GitHub, in your repository's Actions tab" },
    action: "Open the deployment guide",
    start: "Start the deployment",
    found: {
      text: "You follow it on GitHub, in your repository's Actions tab.",
    },
  },
};

// The guide is done in order: the current step is the first one not done,
// and a step after it that is not done yet waits for it ("locked"). A later
// step done early (GitHub connected before AWS) stays done. `steps` is the
// onboarding context's list ({ id, done } in STEP_ORDER).
export const stepStatus = (steps, id) => {
  const step = steps.find((item) => item.id === id);
  if (!step) return null;
  if (step.done) return "done";
  return steps.find((item) => !item.done) === step ? "current" : "locked";
};

// The step a locked step waits for: its id, its number (1-based) and title.
export const blockedBy = (steps) => {
  const current = steps.find((item) => !item.done);
  if (!current) return null;
  return {
    id: current.id,
    number: STEP_ORDER.indexOf(current.id) + 1,
    title: STEPS[current.id].title,
  };
};

// What a locked step says about it.
export const lockedHint = (steps) => {
  const first = blockedBy(steps);
  return first ? `Do step ${first.number} first: ${first.title}.` : null;
};

// Step 1's tour on Settings, Cloud credentials: one point, the page's Add
// credentials button. It ends when the dialog opens; the dialog's own steps
// (awsPoints) take over. `placement: "below"` puts the highlight's card
// under the element when there is room, so it does not cover what the
// element belongs to (here the empty state's title).
export const addCredentialsPoint = {
  label: "Click Add credentials",
  target: "add-credentials",
  text: "A short window opens and walks you through it: open the AWS terminal, run one command, paste the line it prints. Your AWS accounts stay here, in Settings, Cloud credentials.",
  placement: "below",
  done: false,
};

// The parts of the deploy guide (DeployGuideDialog), also listed on the Get
// started page before the user opens it. On a repository connected through
// the GitHub App, OpenPrime set the Argo CD key and the pipeline's secrets
// when it pushed: only starting and approving are left.
export const DEPLOY_PARTS = ["Start the pipeline", "Approve it, twice"];
// An environment on an SSH repository sets them by hand first.
export const MANUAL_DEPLOY_PARTS = [
  "Let Argo CD read your repository",
  "Give the pipeline its three secrets",
  ...DEPLOY_PARTS,
];
// The same on GitLab, whose pipeline (templates/.gitlab-ci.yml) reads CI/CD
// variables and stops at three manual jobs instead of two approval issues.
export const GITLAB_DEPLOY_PARTS = [
  "Let Argo CD read your repository",
  "Give the pipeline its three variables",
  "Start the pipeline",
  "Run the three manual jobs",
];

export const repoUrlOf = (env) =>
  (env?.git_repository || env?.gitRepository)?.url || "";

// Whether OpenPrime manages the environment's repository (GitHub App).
export const managedRepoOf = (env) =>
  (env?.git_repository || env?.gitRepository)?.provider === "github-app";

// "github-app", "gitlab" or "github" (any other SSH host follows GitHub's
// steps without links).
export const deployHostOf = (env) => {
  if (!env || managedRepoOf(env)) return "github-app";
  return gitProviderOf(repoUrlOf(env)) === "gitlab" ? "gitlab" : "github";
};

export const deployPartsOf = (env) =>
  ({
    "github-app": DEPLOY_PARTS,
    gitlab: GITLAB_DEPLOY_PARTS,
    github: MANUAL_DEPLOY_PARTS,
  })[deployHostOf(env)];

// The three parts of the AWS connect dialog. Progress only moves forward: a
// user who opened CloudShell by hand and copied the command has done both.
export const awsPoints = ({ opened, copied, parsed } = {}) => [
  {
    label: "Open the AWS terminal",
    target: "aws-open-cloudshell",
    text: "Click here. AWS opens in a new tab. Sign in, and a terminal called CloudShell opens at the bottom of the page.",
    done: Boolean(opened || copied || parsed),
  },
  {
    label: "Copy the command and run it",
    target: "aws-copy-command",
    text: "Copy the command, paste it into the AWS terminal and press Enter. When it finishes, it prints one line that starts with openprime:",
    done: Boolean(copied || parsed),
  },
  parsed
    ? {
        label: "Paste the line it prints",
        target: "aws-connect",
        text: "Your AWS account is recognized. Click Connect.",
        done: false,
      }
    : {
        label: "Paste the line it prints",
        target: "aws-paste-line",
        text: "Paste that line here and click Connect. Your AWS account number shows up when it worked.",
        done: false,
      },
];

// What matters in the wizard, in the order it is done. Name, state storage
// and repository are all in its first part.
export const wizardPoints = (wizard) => {
  return [
    {
      label: "Name it",
      part: 1,
      target: "wizard-name",
      text: "Type a short name, for example production.",
      done: Boolean(wizard.name?.trim()),
    },
    // The pipeline refuses to run without a remote state backend
    // (templates/.github/scripts/check-backend.sh). The bucket is named after
    // the environment, so it comes right after the name.
    {
      label: "Create the state storage",
      part: 1,
      target: "wizard-create-backend",
      text: "Click Create backend. OpenPrime makes a private S3 bucket in your AWS account where Terraform keeps track of what it built. The pipeline cannot run without it.",
      done: Boolean(wizard.backendReady),
    },
    // Connect GitHub (when not connected yet) and the picker are one field:
    // the wizard rings whichever of the two is there.
    {
      label: "Add a repository",
      part: 1,
      target: "wizard-repo",
      text: "Click Connect GitHub if it asks, then pick your repository or create a new one. OpenPrime pushes to it and sets up its pipeline. With an SSH deploy key, enter the repository's SSH address and add the key.",
      done: Boolean(wizard.repoUrl?.trim()),
    },
    {
      label: "Click Create environment",
      part: null,
      target: "wizard-next",
      text:
        wizard.part < wizard.partCount
          ? "Click Continue. In the next parts pick what you need. Create environment is at the end."
          : "Click Create environment.",
      done: false,
    },
  ];
};

export const pushPoint = (env) =>
  repoUrlOf(env)
    ? {
        label: "Click Push to git",
        target: "push-button",
        text: "Click Push to git. OpenPrime writes the code and sends it to your repository. This step ticks itself when the push succeeds.",
      }
    : {
        label: "Add a repository",
        target: "edit-button",
        text: "This environment has no repository yet. Click Edit and switch on Git repository in the first part of the form.",
      };

// Where a point is when it is not on the current part of the wizard.
export const whereHint = (point, wizard) =>
  point?.part && wizard && wizard.part !== point.part
    ? `This is in part ${point.part} of the form. Click Back to go there.`
    : null;

// What the Get started page lists under the current step before the user
// starts it: what they then do, where the step is done, in order. Labels
// only, no ticks: those show where the step is done (Settings' dialog, the
// wizard, the environment's page). Step 2 has nothing to list: GitHub
// shows its own pages.
export const stepPreview = (step, { pushTarget = null } = {}) => {
  const labels = (points) =>
    points.filter((point) => !point.done).map((point) => point.label);
  if (step === "aws") return labels([addCredentialsPoint, ...awsPoints()]);
  if (step === "environment") return labels(wizardPoints({}));
  if (step === "push") return pushTarget ? [pushPoint(pushTarget).label] : [];
  if (step === "deploy") return deployPartsOf(pushTarget);
  return [];
};
