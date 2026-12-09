import {
  STEPS,
  STEP_ORDER,
  DEPLOY_PARTS,
  addCredentialsPoint,
  awsPoints,
  blockedBy,
  lockedHint,
  pushPoint,
  repoPoints,
  stepPreview,
  stepStatus,
  whereHint,
  wizardPoints,
} from "../guideSteps";

const wizard = (fields) => ({
  part: 1,
  partCount: 3,
  partTitle: "Basic Configuration",
  name: "",
  repoUrl: "",
  ...fields,
});
const currentLabel = (points) => points.find((point) => !point.done)?.label;

describe("awsPoints", () => {
  it("starts at opening the terminal", () => {
    expect(currentLabel(awsPoints({}))).toBe("Open the AWS terminal");
  });

  // Someone who opened CloudShell by hand and copied the command did both.
  it("only moves forward", () => {
    const points = awsPoints({ copied: true });
    expect(points[0].done).toBe(true);
    expect(currentLabel(points)).toBe("Paste the line it prints");
  });

  it("points at Connect once the pasted line is recognized", () => {
    const last = awsPoints({ parsed: true }).at(-1);
    expect(last.target).toBe("aws-connect");
  });
});

describe("wizardPoints", () => {
  it("goes name, state storage, repository, create", () => {
    const after = (fields) => currentLabel(wizardPoints(wizard(fields)));

    expect(after({})).toBe("Name it");
    expect(after({ name: "prod" })).toBe("Create the state storage");
    expect(after({ name: "prod", backendReady: true })).toBe(
      "Pick a repository",
    );
    expect(
      after({
        name: "prod",
        backendReady: true,
        repoUrl: "git@github.com:acme/infra.git",
      }),
    ).toBe("Click Create environment");
  });

  // The pipeline refuses to run without remote state (check-backend.sh), and
  // the guide used to skip it.
  it("points at Create Backend Resources until a bucket is set", () => {
    const storage = wizardPoints(wizard({ name: "prod" }))[1];
    expect(storage.target).toBe("wizard-create-backend");
    expect(storage.done).toBe(false);
  });

  // Connect GitHub and the picker are one point: the wizard shows one of the
  // two, both marked wizard-repo. No address or deploy key to point at.
  it("points at the repository field, not an address or a key", () => {
    const targets = wizardPoints(wizard({})).map((point) => point.target);
    expect(targets).toContain("wizard-repo");
    expect(targets).not.toContain("wizard-repo-url");
    expect(targets).not.toContain("wizard-public-key");
    expect(targets).not.toContain("wizard-deploy-keys-link");
  });

  it("says Continue before the last part and Create on it", () => {
    expect(wizardPoints(wizard({ part: 1 })).at(-1).text).toMatch(
      /^Click Continue/,
    );
    expect(wizardPoints(wizard({ part: 3 })).at(-1).text).toBe(
      "Click Create environment.",
    );
  });
});

describe("whereHint", () => {
  it("sends the user back to the part a field is in", () => {
    const [name] = wizardPoints(wizard({ part: 2 }));
    expect(whereHint(name, wizard({ part: 2 }))).toBe(
      "This is in part 1 of the form. Click Back to go there.",
    );
    expect(whereHint(name, wizard({ part: 1 }))).toBeNull();
  });
});

describe("pushPoint", () => {
  it("points at Push to Git when the environment has a repository", () => {
    expect(
      pushPoint({ git_repository: { url: "git@github.com:a/b.git" } }).target,
    ).toBe("push-button");
  });

  it("points at Edit when it has none", () => {
    expect(pushPoint({ git_repository: null }).target).toBe("edit-button");
  });
});

// The onboarding context's list: { id, done } in STEP_ORDER.
const stepsWith = (...done) =>
  STEP_ORDER.map((id) => ({ id, done: done.includes(id) }));

describe("stepStatus", () => {
  it("makes the first step not done the current one and locks the rest", () => {
    const steps = stepsWith("aws");
    expect(stepStatus(steps, "aws")).toBe("done");
    expect(stepStatus(steps, "repo")).toBe("current");
    expect(stepStatus(steps, "environment")).toBe("locked");
    expect(stepStatus(steps, "push")).toBe("locked");
    expect(stepStatus(steps, "deploy")).toBe("locked");
  });

  // What counts as done does not change: a repository saved before AWS
  // stays done.
  it("keeps a later step done early as done", () => {
    const steps = stepsWith("repo");
    expect(stepStatus(steps, "aws")).toBe("current");
    expect(stepStatus(steps, "repo")).toBe("done");
    expect(stepStatus(steps, "environment")).toBe("locked");
  });

  it("has nothing current or locked once every step is done", () => {
    const steps = stepsWith(...STEP_ORDER);
    expect(STEP_ORDER.map((id) => stepStatus(steps, id))).toEqual(
      Array(5).fill("done"),
    );
    expect(blockedBy(steps)).toBeNull();
    expect(lockedHint(steps)).toBeNull();
  });
});

describe("lockedHint", () => {
  it("names the step to do first", () => {
    expect(lockedHint(stepsWith())).toBe(
      "Do step 1 first: Connect your AWS account.",
    );
    expect(lockedHint(stepsWith("aws", "repo"))).toBe(
      "Do step 3 first: Describe your environment.",
    );
    expect(blockedBy(stepsWith("aws"))).toEqual({
      id: "repo",
      number: 2,
      title: "Create an empty repository on GitHub",
    });
  });
});

describe("where", () => {
  it("says where every step is done, with Settings linked for AWS", () => {
    for (const id of STEP_ORDER) expect(STEPS[id].where.text).toBeTruthy();
    expect(STEPS.aws.where).toEqual({
      text: "In Settings, Cloud credentials",
      to: "/settings/cloud-credentials",
    });
  });
});

// The Get started page's row buttons, the Environments setup panel's start
// button and what a done row says about where its step is now.
describe("action, start and found", () => {
  it("names each row's one primary after what it does", () => {
    expect(STEP_ORDER.map((id) => STEPS[id].action)).toEqual([
      "Connect AWS",
      "Show me how",
      "Create environment",
      "Show me Push to git",
      "Open the deployment guide",
    ]);
  });

  it("gives every step a short action for Start step N", () => {
    for (const id of STEP_ORDER) expect(STEPS[id].start).toBeTruthy();
    expect(STEPS.repo.start).toBe("Create a repository");
  });

  it("says where a done step is, linked where OpenPrime has a page", () => {
    for (const id of STEP_ORDER) expect(STEPS[id].found.text).toBeTruthy();
    expect(STEPS.aws.found).toEqual({
      text: "You find it in Settings, Cloud credentials.",
      to: "/settings/cloud-credentials",
    });
    expect(STEPS.environment.found.to).toBe("/environments");
    // GitHub's steps have no page here; the push links the environment.
    for (const id of ["repo", "push", "deploy"]) {
      expect(STEPS[id].found.to).toBeUndefined();
    }
  });
});

describe("addCredentialsPoint", () => {
  it("points at Settings' Add credentials", () => {
    expect(addCredentialsPoint.target).toBe("add-credentials");
    expect(addCredentialsPoint.label).toBe("Click Add credentials");
    expect(addCredentialsPoint.done).toBe(false);
  });
});

describe("repoPoints", () => {
  it("goes Open GitHub, the address, Continue", () => {
    const points = repoPoints();
    expect(points.map((point) => point.target)).toEqual([
      "repo-open-github",
      "repo-address",
      "repo-save",
    ]);
    // GuideHost finds the shown point by its label.
    expect(new Set(points.map((point) => point.label)).size).toBe(3);
    expect(currentLabel(points)).toBe("Create the repository on GitHub");
  });

  it("ticks Open GitHub once clicked and the address once pasted", () => {
    expect(currentLabel(repoPoints({ opened: true }))).toBe(
      "Paste its address",
    );
    const both = repoPoints({ opened: true, address: true });
    expect(both.map((point) => point.done)).toEqual([true, true, false]);
    expect(currentLabel(both)).toBe("Save it");
  });

  it("names the form's real button", () => {
    expect(repoPoints().at(-1).text).toMatch(/^Click Continue\./);
  });
});

// The highlight's card goes below Add credentials, Open GitHub and Continue,
// clear of the empty state's title, the step's title and the address.
describe("card placement", () => {
  it("asks for below on Add credentials, Open GitHub and Continue", () => {
    expect(addCredentialsPoint.placement).toBe("below");
    expect(repoPoints().map((point) => point.placement)).toEqual([
      "below",
      undefined,
      "below",
    ]);
  });
});

describe("stepPreview", () => {
  it("lists what the user then does, in order", () => {
    expect(stepPreview("aws")).toEqual([
      "Click Add credentials",
      "Open the AWS terminal",
      "Copy the command and run it",
      "Paste the line it prints",
    ]);
    // The repository is picked in the wizard, whatever step 2 saved.
    expect(
      stepPreview("environment", { repoUrl: "git@github.com:acme/infra.git" }),
    ).toEqual([
      "Name it",
      "Create the state storage",
      "Pick a repository",
      "Click Create environment",
    ]);
    expect(
      stepPreview("push", {
        pushTarget: { git_repository: { url: "git@github.com:a/b.git" } },
      }),
    ).toEqual(["Click Push to git"]);
    expect(stepPreview("push", { pushTarget: { id: "env-1" } })).toEqual([
      "Add a repository",
    ]);
    expect(stepPreview("deploy")).toBe(DEPLOY_PARTS);
  });

  it("has nothing for step 2, whose form is on the page", () => {
    expect(stepPreview("repo")).toEqual([]);
  });
});
