import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter, Routes, Route, useLocation } from "react-router";
import { http, HttpResponse } from "msw";
import { server } from "../../mocks/server";
import { ThemeProvider } from "../../contexts/ThemeContext";
import { ToastProvider } from "../../contexts/ToastContext";
import { OnboardingProvider } from "../../contexts/OnboardingContext";
import { SidebarProvider } from "@/components/ui/sidebar";
import GuideHost from "../onboarding/GuideHost";
import GuideSidebarCard from "../onboarding/GuideSidebarCard";
import GetStartedPage from "../GetStartedPage";
import { startConnect } from "../../services/githubService";

// Connect GitHub leaves for GitHub: kept here, so the test sees where to.
vi.mock("../../services/githubService", async (original) => ({
  ...(await original()),
  startConnect: vi.fn().mockResolvedValue(undefined),
}));

// The setup guide as a page (/get-started): the progress, then the five steps
// in two parts (the account once, then one environment at a time) as
// expandable rows with each step's body. Driven by the real
// OnboardingProvider over MSW, with the shell's GuideHost for the deploy
// dialog and the highlight.

const REPO = "git@github.com:acme/infra.git";
const KEY = [{ id: "cred-1", provider: "aws" }];
const PUSHED = {
  id: "env-1",
  git_repository: { url: REPO },
  last_push_status: "succeeded",
};

const INSTALLATION = {
  id: "inst-1",
  installationId: 42,
  accountLogin: "acme",
  revoked: false,
};

let saved;
// `github`: GitHub connected (step 2). Before the GitHub App, step 2 was a
// repository address saved in the preferences; a test that saves one means
// the same: the step done.
function serve({
  credentials = [],
  onboarding,
  github = Boolean(onboarding?.repoUrl),
} = {}) {
  saved = [];
  server.use(
    http.get("*/github/status", () => HttpResponse.json({ enabled: true })),
    http.get("*/github/installations", () =>
      HttpResponse.json({ installations: github ? [INSTALLATION] : [] }),
    ),
    http.get("*/cloud-credentials", () => HttpResponse.json({ credentials })),
    http.get("*/users/me/preferences", () =>
      HttpResponse.json({ preferences: onboarding ? { onboarding } : {} }),
    ),
    http.put("*/users/me/preferences", async ({ request }) => {
      const body = await request.json();
      saved.push(body);
      return HttpResponse.json({ preferences: body });
    }),
  );
}

function LocationProbe() {
  return <p data-testid="location">{useLocation().pathname}</p>;
}

function page({
  environments = [],
  available = true,
  loadError = null,
  onRetry = () => {},
  sidebarCard = false,
  entry = "/get-started",
} = {}) {
  return (
    <ThemeProvider>
      <ToastProvider>
        <MemoryRouter initialEntries={[entry]}>
          <OnboardingProvider environments={environments} available={available}>
            {/* The shell's SidebarProvider gives every page its tooltips. */}
            <SidebarProvider>
              <Routes>
                <Route
                  path="/get-started"
                  element={
                    <GetStartedPage loadError={loadError} onRetry={onRetry} />
                  }
                />
                <Route path="*" element={<LocationProbe />} />
              </Routes>
              {sidebarCard ? <GuideSidebarCard /> : null}
              <GuideHost />
            </SidebarProvider>
          </OnboardingProvider>
        </MemoryRouter>
      </ToastProvider>
    </ThemeProvider>
  );
}

// Both parts of the guide: the account card and the environment card.
const findCard = async () =>
  (await screen.findByRole("region", { name: "Set up your account" }))
    .parentElement;
const accountCard = () =>
  screen.getByRole("region", { name: "Set up your account" });
const environmentCard = () =>
  screen.getByRole("region", { name: /^Your (first )?environment$/ });
// A step's row: the button in its h3.
const row = (card, title) =>
  within(
    within(card).getByRole("heading", { level: 3, name: new RegExp(title) }),
  ).getByRole("button");
const hero = () => screen.getByText("steps done").closest("p");

describe("GetStartedPage", () => {
  it("shows a skeleton under its header until the guide is ready", async () => {
    serve({ credentials: KEY });
    const { rerender } = render(page({ available: false }));

    const heading = screen.getByRole("heading", {
      level: 1,
      name: "Get started with OpenPrime",
    });
    expect(
      screen.getByText(
        "Connect your accounts once, then take each environment from its form to its deployment.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("status", { name: "Loading your setup steps" }),
    ).toHaveAttribute("aria-busy", "true");
    expect(
      screen.queryByRole("region", { name: "Set up your account" }),
    ).not.toBeInTheDocument();
    // The hero waits too, out of the accessibility tree.
    expect(screen.queryByText("steps done").closest("p")).toBeNull();

    rerender(page());

    await findCard();
    expect(
      screen.queryByRole("status", { name: "Loading your setup steps" }),
    ).not.toBeInTheDocument();
    // The header stays mounted from loading to loaded.
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Get started with OpenPrime",
      }),
    ).toBe(heading);
    expect(document.title).toBe("Get started - OpenPrime");
  });

  it("lists the five steps in two parts with what is done and where the user is", async () => {
    serve({ credentials: KEY });
    render(page());

    const card = await findCard();
    expect(hero()).toHaveTextContent("1 / 5 steps done");
    expect(accountCard()).toHaveTextContent("1 / 2");
    expect(accountCard()).toHaveTextContent("50% done");
    expect(environmentCard()).toHaveAccessibleName("Your first environment");
    expect(environmentCard()).toHaveTextContent("0 / 3");
    const titles = (part) =>
      within(part)
        .getAllByRole("heading", { level: 3 })
        .map((h) => h.textContent.trim());
    expect(titles(accountCard())).toEqual([
      "Connect your AWS account",
      "Connect your GitHub account",
    ]);
    expect(titles(environmentCard())).toEqual([
      "Describe your environment",
      "Send the code to your repository",
      "Start the deployment",
    ]);

    const aws = row(card, "Connect your AWS account");
    expect(aws).toHaveAccessibleName("Done Connect your AWS account");
    expect(aws).not.toHaveAttribute("aria-current");

    const github = row(card, "Connect your GitHub account");
    expect(github).toHaveAccessibleName("Connect your GitHub account");
    expect(github).toHaveAttribute("aria-current", "step");

    for (const title of [
      "Describe your environment",
      "Send the code to your repository",
      "Start the deployment",
    ]) {
      expect(row(card, title)).toHaveAccessibleName(title);
      expect(row(card, title)).not.toHaveAttribute("aria-current");
    }
  });

  // Review of #131 (2026-12-10): an OpenPrime without a GitHub App (the
  // self-hosted installs) has nothing to connect; the wizard asks for an SSH
  // repository instead, so the guide does not stop at step 2.
  it("does not wait for GitHub on an OpenPrime without a GitHub App", async () => {
    serve({ credentials: KEY });
    server.use(
      http.get("*/github/status", () => HttpResponse.json({ enabled: false })),
    );
    render(page());

    const card = await findCard();
    expect(row(card, "Connect your GitHub account")).toHaveAccessibleName(
      "Done Connect your GitHub account",
    );
    expect(row(card, "Describe your environment")).toHaveAttribute(
      "aria-current",
      "step",
    );
  });

  // A GitLab user cannot connect GitHub: step 2 takes their word that the
  // repository is elsewhere, and the wizard then asks for SSH.
  it("lets step 2 go on with GitLab or another Git host, and back", async () => {
    serve({ credentials: KEY });
    render(page());

    const card = await findCard();
    const step = row(card, "Connect your GitHub account").closest("li");
    fireEvent.click(
      within(step).getByRole("button", {
        name: "Use GitLab or another Git host",
      }),
    );

    await waitFor(() =>
      expect(row(card, "Connect your GitHub account")).toHaveAccessibleName(
        "Done Connect your GitHub account",
      ),
    );
    expect(saved.at(-1).onboarding).toMatchObject({ sshRepository: true });

    // Still open where it was clicked.
    const github = row(card, "Connect your GitHub account");
    expect(github).toHaveAttribute("aria-expanded", "true");
    const done = github.closest("li");
    expect(
      await within(done).findByText("Using GitLab or another Git host."),
    ).toBeInTheDocument();
    fireEvent.click(
      within(done).getByRole("button", { name: "Use GitHub instead" }),
    );
    await waitFor(() =>
      expect(row(card, "Connect your GitHub account")).toHaveAttribute(
        "aria-current",
        "step",
      ),
    );
    expect(saved.at(-1).onboarding).toMatchObject({ sshRepository: false });
  });

  it("opens the current step on load, with its body", async () => {
    serve({ credentials: KEY });
    render(page());

    const card = await findCard();
    expect(row(card, "Connect your GitHub account")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    for (const title of [
      "Connect your AWS account",
      "Describe your environment",
      "Send the code to your repository",
      "Start the deployment",
    ]) {
      expect(row(card, title)).toHaveAttribute("aria-expanded", "false");
    }
    // Step 2's body: what it is for, and its one button.
    const step = row(card, "Connect your GitHub account").closest("li");
    expect(step).toHaveTextContent(/choose which repositories OpenPrime/);
    expect(
      within(step).getByRole("button", { name: "Connect GitHub" }),
    ).toBeInTheDocument();
    // Closed rows render no body.
    expect(card).not.toHaveTextContent("AWS account connected.");
    expect(card).not.toHaveTextContent(/Pick what you need/);
  });

  it("expands another step next to the current one, and a done step says it is done", async () => {
    serve({ credentials: KEY });
    render(page());
    const card = await findCard();

    const environment = row(card, "Describe your environment");
    fireEvent.click(environment);
    expect(environment).toHaveAttribute("aria-expanded", "true");
    expect(card).toHaveTextContent(/Pick what you need/);
    // An upcoming step says what it is about; its action waits for its turn.
    expect(
      within(card).queryByRole("button", { name: "Create environment" }),
    ).not.toBeInTheDocument();
    expect(row(card, "Connect your GitHub account")).toHaveAttribute(
      "aria-expanded",
      "true",
    );

    const aws = row(card, "Connect your AWS account");
    fireEvent.click(aws);
    expect(aws).toHaveAttribute("aria-expanded", "true");
    expect(card).toHaveTextContent("AWS account connected.");

    fireEvent.click(aws);
    expect(aws).toHaveAttribute("aria-expanded", "false");
    expect(card).not.toHaveTextContent("AWS account connected.");
  });

  it("still lists every step once the environment is set up, and offers the next one", async () => {
    serve({ credentials: KEY, github: true, onboarding: { deployed: true } });
    render(page({ environments: [PUSHED] }));

    const card = await findCard();
    expect(hero()).toHaveTextContent("5 / 5 steps done");
    expect(accountCard()).toHaveTextContent("100% done");
    expect(environmentCard()).toHaveAccessibleName("Your environment");
    expect(environmentCard()).toHaveTextContent("100% done");
    const rows = within(card)
      .getAllByRole("heading", { level: 3 })
      .map((heading) => within(heading).getByRole("button"));
    expect(rows).toHaveLength(5);
    for (const button of rows) {
      expect(button).toHaveAccessibleName(/^Done /);
      expect(button).not.toHaveAttribute("aria-current");
      expect(button).toHaveAttribute("aria-expanded", "false");
    }

    fireEvent.click(row(card, "Start the deployment"));
    expect(card).toHaveTextContent("Deployment started.");

    fireEvent.click(
      within(environmentCard()).getByRole("link", {
        name: "Create another environment",
      }),
    );
    expect(await screen.findByTestId("location")).toHaveTextContent(
      "/environments/create",
    );
  });

  // The environment steps start again for every environment: a newer one
  // not pushed yet is what the guide follows, the set-up one stays listed.
  it("follows the newest environment that is not set up yet", async () => {
    serve({ credentials: KEY, github: true, onboarding: { deployed: true } });
    render(
      page({
        environments: [
          { ...PUSHED, name: "prod", created_at: "2026-11-01T10:00:00Z" },
          {
            id: "env-2",
            name: "staging",
            created_at: "2026-12-01T10:00:00Z",
            git_repository: { url: REPO },
            last_push_status: null,
          },
        ],
      }),
    );

    const card = await findCard();
    expect(hero()).toHaveTextContent("3 / 5 steps done");
    expect(row(card, "Send the code to your repository")).toHaveAttribute(
      "aria-current",
      "step",
    );
    const picker = within(environmentCard()).getByRole("combobox", {
      name: "Environment",
    });
    expect(picker).toHaveDisplayValue("staging");
    expect(
      within(picker)
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["staging", "prod (set up)"]);

    // The set-up one can be looked at again: all its steps done.
    fireEvent.change(picker, { target: { value: "env-1" } });
    expect(hero()).toHaveTextContent("5 / 5 steps done");
    expect(
      within(environmentCard()).getByRole("link", {
        name: "Create another environment",
      }),
    ).toBeInTheDocument();
  });

  // Deployed is remembered per environment, not once for the account.
  it("marks the deployment done for the environment followed only", async () => {
    serve({ credentials: KEY, github: true });
    render(page({ environments: [PUSHED] }));
    const card = await findCard();

    fireEvent.click(within(card).getByRole("button", { name: "Mark as done" }));

    await waitFor(() =>
      expect(saved).toEqual([
        { onboarding: { deployedEnvironments: ["env-1"] } },
      ]),
    );
    expect(hero()).toHaveTextContent("5 / 5 steps done");
  });

  it("leads Connect GitHub to GitHub, and back to this page", async () => {
    serve({ credentials: KEY });
    vi.mocked(startConnect).mockClear();
    render(page());
    const card = await findCard();

    fireEvent.click(
      within(card).getByRole("button", { name: "Connect GitHub" }),
    );

    expect(startConnect).toHaveBeenCalledWith("/get-started");
  });

  it("opens the step another page sent the user to, next to the current one", async () => {
    serve({ credentials: KEY });
    render(
      page({ entry: { pathname: "/get-started", state: { step: "aws" } } }),
    );
    const card = await findCard();

    expect(row(card, "Connect your AWS account")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(card).toHaveTextContent("AWS account connected.");
    expect(row(card, "Connect your GitHub account")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(row(card, "Describe your environment")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("opens a done step when the sidebar card's row is clicked here", async () => {
    serve({ credentials: KEY });
    render(page({ sidebarCard: true }));
    const card = await findCard();
    const sidebar = await screen.findByRole("region", { name: "Get started" });
    expect(row(card, "Connect your AWS account")).toHaveAttribute(
      "aria-expanded",
      "false",
    );

    fireEvent.click(
      within(sidebar).getByRole("button", { name: /Connect your AWS account/ }),
    );

    await waitFor(() =>
      expect(row(card, "Connect your AWS account")).toHaveAttribute(
        "aria-expanded",
        "true",
      ),
    );
    expect(card).toHaveTextContent("AWS account connected.");
  });

  it("leads Connect AWS to Settings, Cloud credentials and shows Add credentials there", async () => {
    serve();
    render(page());
    const card = await findCard();
    const aws = row(card, "Connect your AWS account");
    expect(aws).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(within(card).getByRole("button", { name: "Connect AWS" }));
    expect(await screen.findByTestId("location")).toHaveTextContent(
      "/settings/cloud-credentials",
    );
    // No Settings page in this harness: the card says what to click there
    // without a ring. The dialog is Settings' own, opened by that button.
    expect(
      await screen.findByRole(
        "dialog",
        { name: "Click Add credentials" },
        { timeout: 3000 },
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("dialog", { name: "Connect your AWS account" }),
    ).not.toBeInTheDocument();
  });

  it("leads to the wizard from the current step", async () => {
    serve({ credentials: KEY, onboarding: { repoUrl: REPO } });
    render(page());
    const card = await findCard();

    fireEvent.click(
      within(card).getByRole("button", { name: "Create environment" }),
    );

    expect(await screen.findByTestId("location")).toHaveTextContent(
      "/environments/create",
    );
  });

  // A step after the current one is locked: its row says which step comes
  // first and leads there; nothing else of the step can be done yet.
  it("says what to do first in a locked step, and goes there", async () => {
    serve({ credentials: KEY });
    render(page());
    const card = await findCard();

    const environment = row(card, "Describe your environment");
    expect(environment.querySelector('[data-slot="step-locked"]')).not.toBe(
      null,
    );
    fireEvent.click(environment);
    const step = environment.closest("li");
    const callout = step.querySelector('[data-slot="callout"]');
    expect(callout).toHaveTextContent(
      "Do step 2 first: Connect your GitHub account.",
    );
    expect(callout).toHaveAttribute("data-variant", "neutral");
    // The row's only action besides its own trigger.
    expect(
      within(step)
        .getAllByRole("button")
        .map((button) => button.textContent.trim()),
    ).toEqual(["Describe your environment", "Go to step 2"]);

    vi.mocked(startConnect).mockClear();
    fireEvent.click(within(step).getByRole("button", { name: "Go to step 2" }));
    // Step 2's click: off to GitHub.
    expect(startConnect).toHaveBeenCalledWith("/get-started");
  });

  it("leads a locked step to step 1 on Settings while AWS is not connected", async () => {
    serve();
    render(page());
    const card = await findCard();

    fireEvent.click(row(card, "Start the deployment"));
    const step = row(card, "Start the deployment").closest("li");
    expect(step).toHaveTextContent(
      "Do step 1 first: Connect your AWS account.",
    );
    fireEvent.click(within(step).getByRole("button", { name: "Go to step 1" }));
    expect(await screen.findByTestId("location")).toHaveTextContent(
      "/settings/cloud-credentials",
    );
  });

  // One primary per row, named after what it does (DESIGN principle 1).
  const primaries = (step) =>
    [
      ...step.querySelectorAll('[data-slot="button"][data-variant="default"]'),
    ].map((button) => button.textContent.trim());

  it("gives the current step one primary, and says where it is done", async () => {
    serve({ credentials: KEY });
    render(page());
    const card = await findCard();
    const step = row(card, "Connect your GitHub account").closest("li");

    expect(primaries(step)).toEqual(["Connect GitHub"]);
    expect(step).toHaveTextContent("On GitHub, then back here");
  });

  it("names each current step's primary after its action", async () => {
    const cases = [
      [{}, [], "Connect your AWS account", "Connect AWS"],
      [
        { credentials: KEY },
        [],
        "Connect your GitHub account",
        "Connect GitHub",
      ],
      [
        { credentials: KEY, onboarding: { repoUrl: REPO } },
        [],
        "Describe your environment",
        "Create environment",
      ],
      [
        { credentials: KEY, github: true },
        [
          {
            id: "env-1",
            git_repository: { url: REPO },
            last_push_status: null,
          },
        ],
        "Send the code to your repository",
        "Show me Push to git",
      ],
      [
        { credentials: KEY, github: true },
        [PUSHED],
        "Start the deployment",
        "Open the deployment guide",
      ],
    ];
    for (const [data, environments, title, label] of cases) {
      serve(data);
      const { unmount } = render(page({ environments }));
      const card = await findCard();
      expect(primaries(row(card, title).closest("li"))).toEqual([label]);
      unmount();
    }
  });

  it("shows the push on the environment's page and the deployment in its dialog", async () => {
    serve({ credentials: KEY, github: true });
    const { unmount } = render(
      page({
        environments: [
          {
            id: "env-1",
            git_repository: { url: REPO },
            last_push_status: null,
          },
        ],
      }),
    );
    let card = await findCard();
    fireEvent.click(
      within(card).getByRole("button", { name: "Show me Push to git" }),
    );
    expect(await screen.findByTestId("location")).toHaveTextContent(
      "/environments/env-1",
    );
    unmount();

    serve({ credentials: KEY, github: true });
    render(page({ environments: [PUSHED] }));
    card = await findCard();
    fireEvent.click(
      within(card).getByRole("button", { name: "Open the deployment guide" }),
    );
    expect(
      await screen.findByRole("dialog", { name: "Start the deployment" }),
    ).toBeInTheDocument();
  });

  it("says where a step is done, and where a done step is now", async () => {
    serve({ credentials: KEY, onboarding: { repoUrl: REPO } });
    render(page({ environments: [PUSHED] }));
    const card = await findCard();

    // The current step: where it is done.
    expect(row(card, "Start the deployment").closest("li")).toHaveTextContent(
      "On GitHub, in your repository's Actions tab",
    );
    // Done steps: where to find them, linked where OpenPrime has a page.
    fireEvent.click(row(card, "Connect your AWS account"));
    expect(
      within(card).getByRole("link", {
        name: "You find it in Settings, Cloud credentials.",
      }),
    ).toHaveAttribute("href", "/settings/cloud-credentials");
    fireEvent.click(row(card, "Connect your GitHub account"));
    expect(
      row(card, "Connect your GitHub account").closest("li"),
    ).toHaveTextContent(
      "Each environment's form picks or creates its repository.",
    );
    // The environment steps link the environment they follow.
    fireEvent.click(row(card, "Describe your environment"));
    expect(
      within(card).getByRole("link", { name: "You find it in Environments." }),
    ).toHaveAttribute("href", "/environments/env-1");
    fireEvent.click(row(card, "Send the code to your repository"));
    expect(
      within(card).getByRole("link", {
        name: "Push to git is on your environment's page.",
      }),
    ).toHaveAttribute("href", "/environments/env-1");
  });

  it("links AWS's place while it is the current step", async () => {
    serve();
    render(page());
    const card = await findCard();
    expect(
      within(card).getByRole("link", {
        name: "In Settings, Cloud credentials",
      }),
    ).toHaveAttribute("href", "/settings/cloud-credentials");
  });

  // A done or locked step's click from another page opens its row, which
  // can sit below the fold (on a phone, under Aura's button): the row comes
  // into view and takes the focus.
  it("brings the step another page sent the user to into view, focused", async () => {
    serve();
    const scroll = vi.mocked(Element.prototype.scrollIntoView);
    scroll.mockClear();
    const { unmount } = render(
      page({ entry: { pathname: "/get-started", state: { step: "deploy" } } }),
    );
    const card = await findCard();
    const deploy = row(card, "Start the deployment");

    expect(deploy).toHaveAttribute("aria-expanded", "true");
    await waitFor(() => expect(deploy).toHaveFocus());
    expect(scroll.mock.contexts).toContain(deploy);
    expect(scroll).toHaveBeenCalledWith(
      expect.objectContaining({ block: "start" }),
    );
    unmount();

    // Not without a step to land on.
    scroll.mockClear();
    render(page());
    await findCard();
    expect(scroll).not.toHaveBeenCalled();
  });

  // The lock is not named: a locked row says why in its description, and
  // its "Go to step N" is secondary (the current row, open too, has the
  // primary for the same click).
  it("tells screen readers why a step waits, and keeps one primary for the current step", async () => {
    serve({ credentials: KEY });
    render(page());
    const card = await findCard();

    const environment = row(card, "Describe your environment");
    expect(environment).toHaveAccessibleName("Describe your environment");
    expect(environment).toHaveAccessibleDescription(
      "Do step 2 first: Connect your GitHub account.",
    );
    expect(
      row(card, "Connect your GitHub account"),
    ).not.toHaveAccessibleDescription(/first:/);
    expect(
      row(card, "Connect your AWS account"),
    ).not.toHaveAccessibleDescription(/first:/);

    fireEvent.click(environment);
    const step = environment.closest("li");
    expect(primaries(step)).toEqual([]);
    expect(
      within(step).getByRole("button", { name: "Go to step 2" }),
    ).toHaveAttribute("data-variant", "secondary");
  });

  // Before the user goes, the current step's row says what they will do
  // there (Lukas: "only a short text").
  it("lists what the user will do in the current step", async () => {
    const preview = (step) =>
      within(step)
        .getByRole("list", { name: "What you will do" })
        .querySelectorAll("li");
    const cases = [
      [
        {},
        [],
        "Connect your AWS account",
        [
          "Click Add credentials",
          "Open the AWS terminal",
          "Copy the command and run it",
          "Paste the line it prints",
        ],
      ],
      [
        { credentials: KEY, onboarding: { repoUrl: REPO } },
        [],
        "Describe your environment",
        [
          "Name it",
          "Create the state storage",
          "Add a repository",
          "Click Create environment",
        ],
      ],
      [
        { credentials: KEY, github: true },
        [
          {
            id: "env-1",
            git_repository: { url: REPO },
            last_push_status: null,
          },
        ],
        "Send the code to your repository",
        ["Click Push to git"],
      ],
      [
        { credentials: KEY, github: true },
        [PUSHED],
        "Start the deployment",
        [
          "Let Argo CD read your repository",
          "Give the pipeline its three secrets",
          "Start the pipeline",
          "Approve it, twice",
        ],
      ],
    ];
    for (const [data, environments, title, labels] of cases) {
      serve(data);
      const { unmount } = render(page({ environments }));
      const card = await findCard();
      const step = row(card, title).closest("li");
      expect([...preview(step)].map((item) => item.textContent)).toEqual(
        labels,
      );
      unmount();
    }

    // Step 2 happens on GitHub's own pages: nothing to list.
    serve({ credentials: KEY });
    render(page());
    const card = await findCard();
    expect(
      within(
        row(card, "Connect your GitHub account").closest("li"),
      ).queryByRole("list", {
        name: "What you will do",
      }),
    ).toBeNull();
  });

  it("says why when the environment list failed to load", async () => {
    serve({ credentials: KEY });
    const onRetry = vi.fn();
    render(
      page({
        available: false,
        loadError: { message: "Gateway timeout", requestId: "req-42" },
        onRetry,
      }),
    );

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Get started with OpenPrime",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Couldn't load environments.")).toBeInTheDocument();
    expect(screen.getByText("Gateway timeout")).toBeInTheDocument();
    expect(
      screen.queryByRole("status", { name: "Loading your setup steps" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("steps done")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
