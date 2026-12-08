// What the setup guide says (OP-283). Written for someone without a technical
// background: one sentence per step and one button. Steps that happen inside
// OpenPrime are split into "points": one thing to do, the element it is done on
// (its data-guide name, which the highlight rings) and the sentence shown next
// to it. Pure functions, so the dock and its tests read the same table.

import { deployKeysLink } from "../../utils/repoAddress";

export const STEP_ORDER = ["aws", "repo", "environment", "push", "deploy"];

// Where AWS accounts are kept: step 1 is done there (Settings, Cloud
// credentials), so the user also knows where to find it later.
export const SETTINGS_CREDENTIALS = "/settings/cloud-credentials";

// For the Get started page and the Environments page's setup panel, all new
// fields: `where`, the place a step is done (a link when OpenPrime has a page
// for it); `action`, the label of its row's one primary button; `start`, the
// short action in the setup panel's "Start step N: <start>"; `found`, where
// it is once done (a link when OpenPrime has a page for it; step 4's goes to
// the environment that was pushed, step 2 shows the saved address after it).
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
  repo: {
    title: "Create an empty repository on GitHub",
    description:
      "Your infrastructure code will live there. Create it empty and private.",
    // The push copies the generated tree over a clone of the branch, so files
    // with the same path are replaced (backend environmentService push).
    note: "Already have one? Paste its address instead. Files with the same name, such as README.md, get replaced.",
    doneText: "Repository ready.",
    where: { text: "On GitHub, then here" },
    action: "Show me how",
    start: "Create a repository",
    found: { text: "Saved address:" },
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
      "Your repository's pipeline builds everything in your AWS account. It is set up, started and approved on GitHub; the guide has every link and value ready.",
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
// step done early (a repository saved before AWS) stays done. `steps` is the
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

export const GITHUB_NEW_REPO_URL = "https://github.com/new";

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

// Step 2's tour on the Get started page: Open GitHub, the address field and
// Continue. The guide cannot see GitHub, so opening it counts as done (kept
// in the page's memory, like the deploy keys link); the address is done once
// the field has one. The cards of Open GitHub and Continue go below them,
// clear of the step's title and of the address just pasted.
export const repoPoints = ({ opened, address } = {}) => [
  {
    label: "Create the repository on GitHub",
    target: "repo-open-github",
    text: "Click Open GitHub. GitHub opens in a new tab. Give the repository a name, choose Private, leave Add a README file off and click Create repository.",
    placement: "below",
    done: Boolean(opened),
  },
  {
    label: "Paste its address",
    target: "repo-address",
    text: "GitHub then shows your new repository. Copy its address from your browser's address bar and paste it here.",
    done: Boolean(address),
  },
  {
    label: "Save it",
    target: "repo-save",
    text: "Click Continue. The wizard fills this address in for you in step 3.",
    placement: "below",
    done: false,
  },
];

// The four parts of the deploy guide (DeployGuideDialog), also listed on the
// Get started page before the user opens it.
export const DEPLOY_PARTS = [
  "Let Argo CD read your repository",
  "Give the pipeline its three secrets",
  "Start the pipeline",
  "Approve it, twice",
];

export const repoUrlOf = (env) =>
  (env?.git_repository || env?.gitRepository)?.url || "";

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

// What matters in the wizard, in the order it is done. Name, state storage,
// repository and key are all in its first part.
export const wizardPoints = (wizard) => {
  const deployKeys = deployKeysLink(wizard.repoUrl);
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
    {
      label: "Paste your repository address",
      part: 1,
      target: "wizard-repo-url",
      text: "Paste your repository's SSH address. It starts with git@github.com:",
      done: Boolean(wizard.repoUrl?.trim()),
    },
    {
      label: "Copy the key",
      part: 1,
      target: "wizard-public-key",
      text: "Copy this key with the copy button. Next, you add it to your repository on GitHub.",
      done: Boolean(wizard.keyCopied || wizard.keyEntered),
    },
    // Only where the page that takes the key can be linked (github.com). The
    // guide cannot see GitHub, so opening that page counts as done.
    ...(deployKeys
      ? [
          {
            label: "Add it on GitHub",
            part: 1,
            target: "wizard-deploy-keys-link",
            text: "This opens the page on GitHub where the key goes. Paste the key, tick Allow write access and click Add key. Without write access, OpenPrime cannot send your code to the repository.",
            link: deployKeys,
            done: Boolean(wizard.deployKeysOpened || wizard.keyEntered),
          },
        ]
      : []),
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
// wizard, the environment's page). Step 2's form is on the page itself.
// The wizard leaves out what is filled in already (the repository saved in
// step 2).
export const stepPreview = (step, { repoUrl = "", pushTarget = null } = {}) => {
  const labels = (points) =>
    points.filter((point) => !point.done).map((point) => point.label);
  if (step === "aws") return labels([addCredentialsPoint, ...awsPoints()]);
  if (step === "environment") return labels(wizardPoints({ repoUrl }));
  if (step === "push") return pushTarget ? [pushPoint(pushTarget).label] : [];
  if (step === "deploy") return DEPLOY_PARTS;
  return [];
};
