import { useEffect } from "react";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter, Routes, Route, useLocation } from "react-router";
import { http, HttpResponse } from "msw";
import { server } from "../../../mocks/server";
import { AuthProvider } from "../../../contexts/AuthContext";
import { ThemeProvider } from "../../../contexts/ThemeContext";
import { ToastProvider } from "../../../contexts/ToastContext";
import { SidebarProvider } from "@/components/ui/sidebar";
import {
  OnboardingProvider,
  useOnboarding,
} from "../../../contexts/OnboardingContext";
import AppSidebar from "../../layout/AppSidebar";
import AppTopBar from "../../layout/AppTopBar";
import GetStartedPage from "../../GetStartedPage";
import SettingsPage from "../../SettingsPage";
import GuideHost from "../GuideHost";
import GuideSidebarCard from "../GuideSidebarCard";
import { startConnect } from "../../../services/githubService";

// Connect GitHub leaves for GitHub: kept here, so the test sees where to.
vi.mock("../../../services/githubService", async (original) => ({
  ...(await original()),
  startConnect: vi.fn().mockResolvedValue(undefined),
}));

// The setup guide (OP-283): its card in the sidebar, the host the shell
// mounts once (spotlight, deploy guide) and the Get started page with every
// step's body. Main's GuideDock tests, on the new structure: hovering a
// step's row explains it, clicking it shows the way (the page and the
// highlight there, or the deploy dialog; AWS is connected on Settings, Cloud
// credentials), and the step bodies live on the page.

const REPO = "git@github.com:acme/infra.git";
const KEY = [{ id: "cred-1", provider: "aws" }];

// What the account holds, and every preferences save the guide makes.
let saved;
// GitHub connected (step 2). Before the GitHub App, step 2 was done once a
// repository address was saved in the preferences or an environment had a
// repository; unless a test says (`github`), it is connected in the same
// cases, worked out when the guide renders (renderGuide).
let githubConnected;
const serveGithub = (connected) =>
  server.use(
    http.get("*/github/status", () => HttpResponse.json({ enabled: true })),
    http.get("*/github/installations", () =>
      HttpResponse.json({
        installations: connected
          ? [{ id: "inst-1", accountLogin: "acme", revoked: false }]
          : [],
      }),
    ),
  );
const hasRepository = (env) =>
  Boolean((env?.git_repository || env?.gitRepository)?.url);

function serve({ credentials = [], onboarding, github } = {}) {
  saved = [];
  githubConnected = github ?? (Boolean(onboarding?.repoUrl) || undefined);
  serveGithub(Boolean(githubConnected));
  server.use(
    http.get("*/cloud-credentials", () => HttpResponse.json({ credentials })),
    http.get("*/users/me/preferences", () =>
      HttpResponse.json({
        preferences: onboarding ? { theme: "dark", onboarding } : {},
      }),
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

// Stands in for the wizard: reports its progress the way WizardPage does.
function WizardProbe({ wizard }) {
  const setWizard = useOnboarding().setWizard;
  useEffect(() => setWizard(wizard), [setWizard, wizard]);
  return null;
}

function renderGuide({
  environments = [],
  path = "/environments",
  available = true,
  page = null,
  sidebarOpen = true,
} = {}) {
  if (githubConnected === undefined && environments.some(hasRepository)) {
    serveGithub(true);
  }
  // The shell puts the card in its sidebar (SidebarProvider, which also gives
  // every page its TooltipProvider), routes /get-started and Settings to
  // their pages and mounts GuideHost once; here the test does.
  return render(
    <ThemeProvider>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <OnboardingProvider environments={environments} available={available}>
            <SidebarProvider defaultOpen={sidebarOpen}>
              <Routes>
                <Route path="/get-started" element={<GetStartedPage />} />
                <Route path="/settings/:tab" element={<SettingsPage />} />
                <Route path="*" element={page} />
              </Routes>
              <LocationProbe />
              <GuideSidebarCard />
              <GuideHost />
            </SidebarProvider>
          </OnboardingProvider>
        </MemoryRouter>
      </ToastProvider>
    </ThemeProvider>,
  );
}

// jsdom lays nothing out: the elements the guide points at get a box of
// their own, a different one each, so the ring shows which one it marks.
const TARGETS = [
  "repo-address",
  "wizard-name",
  "wizard-create-backend",
  "wizard-repo",
  "wizard-next",
  "push-button",
  "edit-button",
  "repo-open-github",
  "repo-save",
  "add-credentials",
];
const topOf = (target) => 200 + TARGETS.indexOf(target) * 60;
let layout;
function layOut() {
  const real = Element.prototype.getBoundingClientRect;
  layout = vi
    .spyOn(Element.prototype, "getBoundingClientRect")
    .mockImplementation(function box() {
      const target = this.getAttribute("data-guide");
      if (!TARGETS.includes(target)) return real.call(this);
      const top = topOf(target);
      return {
        left: 400,
        top,
        width: 200,
        height: 40,
        right: 600,
        bottom: top + 40,
        x: 400,
        y: top,
      };
    });
}
afterEach(() => {
  layout?.mockRestore();
  layout = null;
});
// The ring hugs the element it marks, 4 px around it.
const ring = () => document.querySelector('[data-slot="guide-ring"]');
const ringsAt = (target) =>
  expect(ring()).toHaveStyle({ top: `${topOf(target) - 4}px` });
// The tour's layer under the ring that takes a click outside it.
const catcher = () => document.querySelector('[data-slot="guide-catcher"]');

// The wizard's fields the guide points at, as the page would have them.
const WIZARD_FIELDS = (
  <>
    <input aria-label="Name" data-guide="wizard-name" />
    <button type="button" data-guide="wizard-create-backend">
      Create backend
    </button>
    <select aria-label="Repository" data-guide="wizard-repo" />
    <button type="button" data-guide="wizard-next">
      Continue
    </button>
  </>
);

const findCard = () => screen.findByRole("region", { name: "Get started" });
// The row of the step the guide is at; its second line is the current point
// on this page. Read through the DOM: behind a modal dialog the card is
// aria-hidden but still ticks.
const currentRow = (card) => card.querySelector('[aria-current="step"]');
const stepRow = async (title) =>
  within(await findCard()).getByRole("button", { name: new RegExp(title) });
// Clicking a step's row shows the way to it.
async function clickStep(title) {
  const row = await stepRow(title);
  fireEvent.click(row);
  return row;
}
// What the polite status regions say.
const announced = () =>
  screen.getAllByRole("status").map((region) => region.textContent);
// The highlight's card next to the element it rings.
const findHighlight = (name, options) =>
  screen.findByRole("dialog", { name }, options);
// A step on the Get started page: its row (the button in its h3) and body.
const pageStep = async (title) => {
  const account = await screen.findByRole("region", {
    name: "Set up your account",
  });
  return within(
    within(account.parentElement).getByRole("heading", {
      level: 3,
      name: new RegExp(title),
    }),
  )
    .getByRole("button")
    .closest("li");
};

describe("Setup guide", () => {
  it("starts a new user at connecting AWS, with nothing done", async () => {
    serve();
    renderGuide();

    const card = await findCard();
    expect(card).toHaveTextContent("0% done");
    expect(currentRow(card)).toHaveTextContent("Connect your AWS account");
    // Hovering the row explains the step.
    fireEvent.pointerOver(currentRow(card));
    const explained = (await screen.findByText("Step 1 of 5")).closest(
      '[data-slot="hover-card-content"]',
    );
    expect(explained).toHaveTextContent("Connect your AWS account");
  });

  it("connects AWS on Settings and follows the dialog's three parts", async () => {
    serve();
    layOut();
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
    });
    renderGuide();
    const card = await findCard();

    // The step's row leads to Settings, Cloud credentials and shows its Add
    // credentials, which opens the dialog.
    await clickStep("Connect your AWS account");
    expect(screen.getByTestId("location")).toHaveTextContent(
      "/settings/cloud-credentials",
    );
    const highlight = await findHighlight("Click Add credentials");
    fireEvent.click(screen.getByRole("button", { name: "Add credentials" }));
    expect(
      await screen.findByRole("dialog", { name: "Connect your AWS account" }),
    ).toBeInTheDocument();
    // The highlight ends there: the dialog's own steps take over.
    await waitFor(() => expect(highlight).not.toBeInTheDocument());
    // The dialog is modal: the card ticks behind it but is out of reach.
    expect(
      screen.queryByRole("region", { name: "Get started" }),
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(currentRow(card)).toHaveTextContent("Open the AWS terminal"),
    );

    fireEvent.click(screen.getByRole("button", { name: /Copy command/ }));
    await waitFor(() =>
      expect(currentRow(card)).toHaveTextContent("Paste the line it prints"),
    );
  });

  // Every overlay returns focus to its opener: the highlight a row started
  // returns it to the step's row, the dialog Add credentials opened to Add
  // credentials.
  it("gives the focus back to the row when the AWS highlight ends, and to Add credentials when its dialog closes", async () => {
    serve();
    layOut();
    renderGuide();
    const row = await stepRow("Connect your AWS account");

    row.focus();
    fireEvent.click(row);
    const highlight = await findHighlight("Click Add credentials");
    await waitFor(() =>
      expect(highlight).toContainElement(document.activeElement),
    );
    fireEvent.keyDown(document.activeElement, { key: "Escape" });

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(row).toHaveFocus();
    // Still where AWS accounts live.
    expect(screen.getByTestId("location")).toHaveTextContent(
      "/settings/cloud-credentials",
    );

    const add = screen.getByRole("button", { name: "Add credentials" });
    add.focus();
    fireEvent.click(add);
    const dialog = await screen.findByRole("dialog", {
      name: "Connect your AWS account",
    });
    await waitFor(() =>
      expect(dialog).toContainElement(document.activeElement),
    );
    fireEvent.keyDown(document.activeElement, { key: "Escape" });

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(add).toHaveFocus());
  });

  it("ticks steps from real data and saves the deployment tick in the account", async () => {
    serve({ credentials: KEY });
    renderGuide({
      environments: [
        {
          id: "env-1",
          git_repository: { url: REPO },
          last_push_status: "succeeded",
        },
      ],
      path: "/get-started",
    });

    expect(await findCard()).toHaveTextContent("80% done");
    fireEvent.click(
      within(await pageStep("Start the deployment")).getByRole("button", {
        name: "Mark as done",
      }),
    );

    await waitFor(() =>
      expect(saved).toEqual([
        { onboarding: { deployedEnvironments: ["env-1"] } },
      ]),
    );
    expect(
      screen.queryByRole("region", { name: "Get started" }),
    ).not.toBeInTheDocument();
    expect(
      await screen.findByText("Your environment is set up."),
    ).toBeInTheDocument();
  });

  // The dead end reported on 2026-11-24: the repository was created on
  // GitHub and nothing in the guide said how to move on.
  it("carries the AWS key connected in step 1 over to the deployment step", async () => {
    const credentials = [];
    serve();
    server.use(
      http.get("*/cloud-credentials", () => HttpResponse.json({ credentials })),
      http.post("*/cloud-credentials", async ({ request }) => {
        const body = await request.json();
        credentials.push({ id: "cred-1", name: body.name, provider: "aws" });
        return HttpResponse.json(credentials[0], { status: 201 });
      }),
    );
    renderGuide({
      environments: [
        {
          id: "env-1",
          git_repository: { url: REPO },
          last_push_status: "succeeded",
        },
      ],
    });
    const card = await findCard();

    // Connected on Settings, Cloud credentials, where the row leads.
    await clickStep("Connect your AWS account");
    fireEvent.click(
      await screen.findByRole("button", { name: "Add credentials" }),
    );
    fireEvent.change(
      await screen.findByPlaceholderText(/^openprime:123456789012:AKIA/),
      {
        target: {
          value:
            "openprime:123456789012:AKIAIOSFODNN7EXAMPLE:wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
        },
      },
    );
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));
    await waitFor(() =>
      expect(currentRow(card)).toHaveTextContent("Start the deployment"),
    );

    // The step's row is its Show me how.
    await clickStep("Start the deployment");
    const dialog = await screen.findByRole("dialog", {
      name: "Start the deployment",
    });
    expect(
      within(dialog).getByText(/The AWS key from step 1 is filled in below/),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("AKIAIOSFODNN7EXAMPLE"),
    ).toBeInTheDocument();
  });

  it("walks the deployment in a dialog and finishes the guide from there", async () => {
    serve({ credentials: KEY });
    renderGuide({
      environments: [
        {
          id: "env-1",
          git_repository: { url: REPO },
          last_push_status: "succeeded",
        },
      ],
    });

    await clickStep("Start the deployment");
    const dialog = await screen.findByRole("dialog", {
      name: "Start the deployment",
    });
    expect(
      within(dialog).getByRole("link", { name: /Open Terraform Deployment/ }),
    ).toHaveAttribute(
      "href",
      "https://github.com/acme/infra/actions/workflows/terraform-deploy.yml",
    );

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Both approved, done" }),
    );

    await waitFor(() =>
      expect(saved).toEqual([
        { onboarding: { deployedEnvironments: ["env-1"] } },
      ]),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Get started" }),
    ).not.toBeInTheDocument();
  });

  // Collapsed there are no steps below: the card says nothing, the tick is
  // still read out.
  it("announces a tick without a line in the collapsed card", async () => {
    serve({
      credentials: KEY,
      github: false,
      onboarding: { collapsed: true },
    });
    renderGuide({ path: "/get-started" });
    const card = await findCard();
    await pageStep("Connect your GitHub account");

    // Connected on GitHub, back in this tab: the guide looks again.
    serveGithub(true);
    document.dispatchEvent(new Event("visibilitychange"));

    await waitFor(() =>
      expect(announced()).toContain(
        "GitHub connected. Next step: Describe your environment.",
      ),
    );
    expect(card).not.toHaveTextContent("Next step below.");
  });

  it("reads its ticks and its collapsed state from the account", async () => {
    serve({ credentials: KEY, onboarding: { repoUrl: REPO, collapsed: true } });
    renderGuide();

    const card = await findCard();
    const header = within(card).getByRole("button", { name: /Get started/ });
    expect(header).toHaveAttribute("aria-expanded", "false");
    expect(card).toHaveTextContent("40% done");
    expect(currentRow(card)).toBeNull();
    fireEvent.click(header);

    expect(header).toHaveAttribute("aria-expanded", "true");
    expect(currentRow(card)).toHaveTextContent("Describe your environment");
    await waitFor(() =>
      expect(saved).toEqual([
        { onboarding: { repoUrl: REPO, collapsed: false } },
      ]),
    );
  });

  it("in the wizard, says which part the user is in and what is next", async () => {
    serve({ credentials: KEY, onboarding: { repoUrl: REPO } });
    renderGuide({
      path: "/environments/create",
      page: (
        <WizardProbe
          wizard={{
            part: 1,
            partCount: 3,
            partTitle: "Basic Configuration",
            name: "prod",
            backendReady: true,
            repoUrl: "",
          }}
        />
      ),
    });

    // The card keeps the current point in view.
    const card = await findCard();
    await waitFor(() =>
      expect(currentRow(card)).toHaveTextContent("Pick a repository"),
    );
    // Its explanation says where in the form the user is.
    fireEvent.pointerOver(currentRow(card));
    const explained = (await screen.findByText("Step 3 of 5")).closest(
      '[data-slot="hover-card-content"]',
    );
    expect(explained).toHaveTextContent(
      "One form in 3 parts. You are in part 1: Basic Configuration.",
    );
    expect(
      within(explained).queryByRole("button", { name: "Create environment" }),
    ).not.toBeInTheDocument();
  });

  it("sends the user back when the next field is in an earlier part", async () => {
    serve({ credentials: KEY, onboarding: { repoUrl: REPO } });
    renderGuide({
      path: "/environments/create",
      page: (
        <WizardProbe
          wizard={{
            part: 2,
            partCount: 3,
            partTitle: "Services Configuration",
            name: "prod",
            repoUrl: "",
          }}
        />
      ),
    });

    await waitFor(async () =>
      expect(currentRow(await findCard())).toHaveTextContent(
        "Create the state storage",
      ),
    );
    await clickStep("Describe your environment");
    expect(await findHighlight("Create the state storage")).toHaveTextContent(
      "This is in part 1 of the form. Click Back to go there.",
    );
    // Nothing on this part of the form to ring.
    expect(ring()).toBeNull();
  });

  it("leads to the environment to push, and there points at Push to Git", async () => {
    serve({ credentials: KEY });
    const environments = [
      { id: "env-1", git_repository: { url: REPO }, last_push_status: null },
    ];
    renderGuide({ environments });

    await clickStep("Send the code to your repository");

    expect(screen.getByTestId("location")).toHaveTextContent(
      "/environments/env-1",
    );
    await waitFor(async () =>
      expect(currentRow(await findCard())).toHaveTextContent(
        "Click Push to git",
      ),
    );
  });

  it("shows where to click on request and goes quiet again on Escape", async () => {
    serve({ credentials: KEY });
    const environments = [
      { id: "env-1", git_repository: { url: REPO }, last_push_status: null },
    ];
    // jsdom lays nothing out, so the target reports a size of its own.
    const placed = (element) => {
      if (element) {
        element.getBoundingClientRect = () => ({
          left: 900,
          top: 120,
          width: 150,
          height: 44,
          right: 1050,
          bottom: 164,
        });
      }
    };
    renderGuide({
      environments,
      path: "/environments/env-1",
      page: (
        <button type="button" data-guide="push-button" ref={placed}>
          Push to Git
        </button>
      ),
    });

    // A click on the step's row is its "Show me where".
    const row = await clickStep("Send the code to your repository");
    const callout = await findHighlight("Click Push to git");
    expect(callout).toHaveTextContent(
      "OpenPrime writes the code and sends it to your repository.",
    );
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(row).toHaveFocus();
  });

  it("cannot show a field that is not on the page", async () => {
    serve({ credentials: KEY });
    renderGuide({
      environments: [
        { id: "env-1", git_repository: { url: REPO }, last_push_status: null },
      ],
      path: "/environments/env-1",
    });

    await clickStep("Send the code to your repository");
    // No ring around nothing: after a moment the card says what to do
    // without one.
    expect(
      await findHighlight("Click Push to git", { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(ring()).toBeNull();
  });

  it("stays away while the environment list failed to load", async () => {
    serve();
    renderGuide({ available: false });

    await waitFor(() => expect(saved).toEqual([]));
    expect(
      screen.queryByRole("region", { name: "Get started" }),
    ).not.toBeInTheDocument();
  });

  // On the highlighted row (bg-sidebar-accent) muted-foreground is below AA
  // in light: the card's muted lines are the sidebar's 70 % foreground.
  it("draws the point line and done titles in the sidebar's muted text", async () => {
    serve({ credentials: KEY });
    renderGuide({
      environments: [
        { id: "env-1", git_repository: { url: REPO }, last_push_status: null },
      ],
      path: "/environments/env-1",
      page: (
        <button type="button" data-guide="push-button">
          Push to git
        </button>
      ),
    });
    const card = await findCard();
    await waitFor(() =>
      expect(currentRow(card)).toHaveTextContent("Click Push to git"),
    );
    const point = within(currentRow(card)).getByText("Click Push to git");
    expect(point).toHaveClass("text-sidebar-foreground/70");
    expect(point).not.toHaveClass("text-muted-foreground");
    const done = within(card).getByText("Connect your AWS account");
    expect(done).toHaveClass("text-sidebar-foreground/70", "line-through");
  });

  it("marks done steps and links to all of them", async () => {
    serve({ credentials: KEY });
    renderGuide();

    const card = await findCard();
    expect(
      within(card).getByRole("button", { name: /Connect your AWS account/ }),
    ).toContainElement(within(card).getByRole("img", { name: "Done" }));
    expect(
      within(card).getByRole("link", { name: "View all steps" }),
    ).toHaveAttribute("href", "/get-started");

    // A done step opens on the Get started page and says what was done.
    await clickStep("Connect your AWS account");
    expect(screen.getByTestId("location")).toHaveTextContent("/get-started");
    const step = await pageStep("Connect your AWS account");
    expect(
      within(step).getByRole("button", { name: /Connect your AWS account/ }),
    ).toHaveAttribute("aria-expanded", "true");
    expect(step).toHaveTextContent("AWS account connected.");
    expect(
      within(step).queryByRole("button", { name: "Connect AWS" }),
    ).not.toBeInTheDocument();
    // No highlight for a step that is done.
    expect(
      screen.queryByRole("dialog", { name: "Connect your AWS account" }),
    ).not.toBeInTheDocument();
  });
});

describe("Setup guide: hover explains, click shows the way", () => {
  it("explains a step on hover and on keyboard focus, and describes the row", async () => {
    serve({ credentials: KEY });
    renderGuide();
    const card = await findCard();
    const row = await stepRow("Connect your GitHub account");
    const description =
      "Your infrastructure code lives in a GitHub repository. Connect GitHub once and choose which repositories OpenPrime may use.";
    // Everything the card says: the description.
    expect(row).toHaveAccessibleDescription(description);

    fireEvent.pointerOver(row);
    const explained = (await screen.findByText("Step 2 of 5")).closest(
      '[data-slot="hover-card-content"]',
    );
    expect(explained).toHaveTextContent("Connect your GitHub account");
    expect(explained).toHaveTextContent(description);
    // Read only.
    expect(within(explained).queryByRole("button")).not.toBeInTheDocument();
    expect(within(explained).queryByRole("link")).not.toBeInTheDocument();
    // React's pointer leave comes from pointerout. The card waits 300 ms
    // before it closes: time to move the pointer across the gap onto it.
    fireEvent.pointerOut(row);
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(screen.getByText("Step 2 of 5")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByText("Step 2 of 5")).not.toBeInTheDocument(),
    );

    // From the card's header to the row with the keyboard.
    within(card)
      .getByRole("button", { name: /Get started/ })
      .focus();
    const environment = await stepRow("Describe your environment");
    environment.focus();
    expect(await screen.findByText("Step 3 of 5")).toBeInTheDocument();
    row.focus();
    await waitFor(() =>
      expect(screen.queryByText("Step 3 of 5")).not.toBeInTheDocument(),
    );
    expect(await screen.findByText("Step 2 of 5")).toBeInTheDocument();
  });

  it("takes step 3 to the wizard and rings its current point", async () => {
    serve({ credentials: KEY, onboarding: { repoUrl: REPO } });
    layOut();
    renderGuide({
      page: (
        <>
          <WizardProbe
            wizard={{
              part: 1,
              partCount: 3,
              partTitle: "Basic Configuration",
              name: "prod",
              repoUrl: REPO,
            }}
          />
          {WIZARD_FIELDS}
        </>
      ),
    });

    await clickStep("Describe your environment");

    expect(screen.getByTestId("location")).toHaveTextContent(
      "/environments/create",
    );
    expect(await findHighlight("Create the state storage")).toHaveTextContent(
      "Click Create backend.",
    );
    ringsAt("wizard-create-backend");
  });

  it("takes step 4 to the environment to push and rings Push to git", async () => {
    serve({ credentials: KEY });
    layOut();
    renderGuide({
      environments: [
        { id: "env-7", git_repository: { url: REPO }, last_push_status: null },
      ],
      page: (
        <button type="button" data-guide="push-button">
          Push to git
        </button>
      ),
    });

    await clickStep("Send the code to your repository");

    expect(screen.getByTestId("location")).toHaveTextContent(
      "/environments/env-7",
    );
    expect(await findHighlight("Click Push to git")).toBeInTheDocument();
    ringsAt("push-button");
  });

  // The router moves in a transition, after the click's own update: the
  // highlight waits for the page the click leads to, even when the page the
  // user leaves has a point of the step too (another environment's Edit).
  it("takes step 4 from another environment to the one to push", async () => {
    serve({ credentials: KEY });
    layOut();
    renderGuide({
      // The guide follows the newest one not pushed yet: env-7.
      environments: [
        {
          id: "env-2",
          created_at: "2026-11-01T10:00:00Z",
          last_push_status: null,
        },
        {
          id: "env-7",
          created_at: "2026-12-01T10:00:00Z",
          git_repository: { url: REPO },
          last_push_status: null,
        },
      ],
      path: "/environments/env-2",
      page: (
        <>
          <button type="button" data-guide="edit-button">
            Edit
          </button>
          <button type="button" data-guide="push-button">
            Push to git
          </button>
        </>
      ),
    });
    // Not the environment followed: no point of its own here.
    await waitFor(async () =>
      expect(currentRow(await findCard())).toHaveTextContent(
        "Send the code to your repository",
      ),
    );
    expect(currentRow(await findCard())).not.toHaveTextContent(
      "Add a repository",
    );

    await clickStep("Send the code to your repository");

    expect(screen.getByTestId("location")).toHaveTextContent(
      "/environments/env-7",
    );
    expect(await findHighlight("Click Push to git")).toBeInTheDocument();
    ringsAt("push-button");
  });

  it("takes step 1 to Settings without its dialog, and opens step 5's dialog without a highlight", async () => {
    const pushed = [
      {
        id: "env-1",
        git_repository: { url: REPO },
        last_push_status: "succeeded",
      },
    ];
    serve();
    layOut();
    const { unmount } = renderGuide({ environments: pushed });

    await clickStep("Connect your AWS account");
    const aws = await findHighlight("Click Add credentials");
    // Only the highlight: the user opens the dialog with Add credentials.
    expect(screen.getAllByRole("dialog")).toEqual([aws]);
    expect(screen.getByTestId("location")).toHaveTextContent(
      "/settings/cloud-credentials",
    );
    ringsAt("add-credentials");
    unmount();

    serve({ credentials: KEY });
    renderGuide({ environments: pushed });
    await clickStep("Start the deployment");
    const deploy = await screen.findByRole("dialog", {
      name: "Start the deployment",
    });
    expect(screen.getAllByRole("dialog")).toEqual([deploy]);
    expect(screen.getByTestId("location")).toHaveTextContent("/environments");
  });

  it("walks the points with Next and ends with Got it, back on the row", async () => {
    serve({ credentials: KEY, onboarding: { repoUrl: REPO } });
    layOut();
    renderGuide({
      path: "/environments/create",
      page: (
        <>
          <WizardProbe
            wizard={{
              part: 1,
              partCount: 3,
              partTitle: "Basic Configuration",
              name: "",
              repoUrl: "",
            }}
          />
          {WIZARD_FIELDS}
        </>
      ),
    });

    const row = await clickStep("Describe your environment");
    const card = await findHighlight("Name it");
    ringsAt("wizard-name");
    const next = within(card).getByRole("button", { name: "Next" });
    expect(next).toHaveFocus();

    const walk = [
      ["Create the state storage", "wizard-create-backend"],
      ["Pick a repository", "wizard-repo"],
    ];
    for (const [label, target] of walk) {
      fireEvent.click(next);
      expect(await findHighlight(label)).toBe(card);
      ringsAt(target);
    }
    fireEvent.click(next);
    expect(await findHighlight("Click Create environment")).toBe(card);
    ringsAt("wizard-next");
    expect(next).toHaveTextContent("Got it");

    fireEvent.click(next);
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    // Back to the passive ring on the current point (the card is in view).
    ringsAt("wizard-name");
    expect(row).toHaveFocus();
  });

  // The guide is done in order (GETSTARTED.md 2 and 3): a step after the
  // current one opens on the Get started page, where it says why it waits.
  it("opens a step that waits for the current one on the Get started page, without a highlight", async () => {
    serve();
    renderGuide();

    for (const title of [
      "Describe your environment",
      "Send the code to your repository",
      "Start the deployment",
    ]) {
      await clickStep(title);
      expect(screen.getByTestId("location")).toHaveTextContent("/get-started");
      const step = await pageStep(title);
      await waitFor(() =>
        expect(
          within(step).getByRole("button", { name: new RegExp(title) }),
        ).toHaveAttribute("aria-expanded", "true"),
      );
    }
    // No highlight, no wizard, no deploy guide.
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  // The guide is done in order: a step after the current one shows a lock
  // and a muted title, and says which step comes first.
  it("locks the steps after the current one and says which comes first", async () => {
    serve({ credentials: KEY });
    renderGuide();
    const card = await findCard();
    const hint = "Do step 2 first: Connect your GitHub account.";

    const locked = await stepRow("Describe your environment");
    expect(locked.querySelector('[data-slot="step-locked"]')).not.toBeNull();
    // The lock is not part of its name.
    expect(locked).toHaveAccessibleName("Describe your environment");
    const title = within(locked).getByText("Describe your environment");
    expect(title).toHaveClass("text-sidebar-foreground/70");
    expect(title).not.toHaveClass("line-through");
    // Its description ends with the hint, for screen readers without the card.
    expect(locked).toHaveAccessibleDescription(
      `Pick what you need, for example a Kubernetes cluster and a database. The guide shows what matters in each part of the form. ${hint}`,
    );
    fireEvent.pointerOver(locked);
    const explained = (await screen.findByText("Step 3 of 5")).closest(
      '[data-slot="hover-card-content"]',
    );
    expect(explained.lastElementChild).toHaveTextContent(hint);

    // The current step's marker is the one in the primary; it has no lock.
    const current = currentRow(card);
    expect(current.querySelector('[data-slot="step-locked"]')).toBeNull();
    expect(current.querySelector("svg")).toHaveClass("text-primary");
    expect(current).not.toHaveAccessibleDescription(/first:/);
    // A done step is neither.
    const done = await stepRow("Connect your AWS account");
    expect(done.querySelector('[data-slot="step-locked"]')).toBeNull();
    expect(done).not.toHaveAccessibleDescription(/first:/);
  });

  // GETSTARTED.md 6: the badge was grey on grey in dark mode.
  it("gives the explanation's step badge foreground text on an outline", async () => {
    serve();
    renderGuide();
    fireEvent.pointerOver(await stepRow("Connect your AWS account"));
    const badge = await screen.findByText("Step 1 of 5");
    expect(badge).toHaveAttribute("data-variant", "outline");
    expect(badge).toHaveClass("border-border", "text-foreground");
    expect(badge).not.toHaveClass("bg-muted", "text-muted-foreground");
  });

  // What counts as done does not change: a repository saved before AWS
  // stays done and opens as done, and step 1 is still the current one.
  it("keeps a step done early as done", async () => {
    serve({ onboarding: { repoUrl: REPO } });
    renderGuide();
    const card = await findCard();
    expect(currentRow(card)).toHaveTextContent("Connect your AWS account");

    await clickStep("Connect your GitHub account");
    expect(screen.getByTestId("location")).toHaveTextContent("/get-started");
    expect(await pageStep("Connect your GitHub account")).toHaveTextContent(
      "GitHub connected.",
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  // Langdock's overlay: the rest of the app is dimmed, a click on it ends
  // the highlight and leaves the user where they are.
  it("dims Settings around Add credentials and ends on a click outside", async () => {
    serve();
    layOut();
    renderGuide();

    await clickStep("Connect your AWS account");
    const highlight = await findHighlight("Click Add credentials");
    expect(highlight).toHaveTextContent(
      "Your AWS accounts stay here, in Settings, Cloud credentials.",
    );
    // One point: no "1 of 1".
    expect(highlight).not.toHaveTextContent(/\d of \d/);
    ringsAt("add-credentials");
    expect(ring()).toHaveClass("guide-dim");
    // The hole is the ring's box: Add credentials stays clickable.
    const top = topOf("add-credentials");
    expect(catcher().style.clipPath).toContain(
      `396px ${top - 4}px, 396px ${top + 44}px, 604px ${top + 44}px, 604px ${top - 4}px`,
    );

    fireEvent.pointerDown(catcher(), { pointerType: "mouse" });
    fireEvent.click(catcher());
    await waitFor(() => expect(highlight).not.toBeInTheDocument());
    expect(catcher()).toBeNull();
    expect(screen.getByTestId("location")).toHaveTextContent(
      "/settings/cloud-credentials",
    );
    expect(
      screen.queryByRole("dialog", { name: "Connect your AWS account" }),
    ).not.toBeInTheDocument();
  });

  // A keyboard user reaches the ringed element from the card: Tab from its
  // last control goes there and the highlight stays; Shift+Tab comes back.
  it("lets the keyboard go from the card to Add credentials and back", async () => {
    serve();
    layOut();
    renderGuide();

    await clickStep("Connect your AWS account");
    const highlight = await findHighlight("Click Add credentials");
    await waitFor(() =>
      expect(highlight).toContainElement(document.activeElement),
    );
    const close = within(highlight).getByRole("button", { name: "Close" });
    const add = screen.getByRole("button", { name: "Add credentials" });

    fireEvent.keyDown(close, { key: "Tab" });
    expect(add).toHaveFocus();
    expect(highlight).toBeInTheDocument();

    fireEvent.keyDown(add, { key: "Tab", shiftKey: true });
    expect(close).toHaveFocus();
    expect(highlight).toBeInTheDocument();
    // Below md, Close has a 44 px hit area around its small X (icon-xs).
    expect(close).toHaveClass("max-md:before:size-11");
  });

  // The row that started it went away with its page: Escape leaves the
  // focus on the element the card pointed at, not on the page's landmark.
  it("gives the focus to Add credentials when the highlight's origin is gone", async () => {
    serve();
    layOut();
    renderGuide({ path: "/get-started" });

    fireEvent.click(
      within(await pageStep("Connect your AWS account")).getByRole("button", {
        name: "Connect AWS",
      }),
    );
    const highlight = await findHighlight("Click Add credentials");
    await waitFor(() =>
      expect(highlight).toContainElement(document.activeElement),
    );
    fireEvent.keyDown(document.activeElement, { key: "Escape" });

    await waitFor(() => expect(highlight).not.toBeInTheDocument());
    expect(
      screen.getByRole("button", { name: "Add credentials" }),
    ).toHaveFocus();
  });

  // Step 1 ends on Settings, where the empty state's Add credentials makes
  // way for the list's: the focus goes there, and the page says what comes
  // next (the sidebar card is not on screen on a phone).
  it("after the first AWS account, keeps the focus on Add credentials and says what is next", async () => {
    const credentials = [];
    serve();
    server.use(
      http.get("*/cloud-credentials", () => HttpResponse.json({ credentials })),
      http.post("*/cloud-credentials", async ({ request }) => {
        const body = await request.json();
        credentials.push({ id: "cred-1", name: body.name, provider: "aws" });
        return HttpResponse.json(credentials[0], { status: 201 });
      }),
    );
    layOut();
    renderGuide();

    await clickStep("Connect your AWS account");
    await findHighlight("Click Add credentials");
    const add = screen.getByRole("button", { name: "Add credentials" });
    add.focus();
    fireEvent.click(add);
    fireEvent.change(
      await screen.findByPlaceholderText(/^openprime:123456789012:AKIA/),
      {
        target: {
          value:
            "openprime:123456789012:AKIAIOSFODNN7EXAMPLE:wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
        },
      },
    );
    fireEvent.click(screen.getByRole("button", { name: "Connect" }));

    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Connect your AWS account" }),
      ).not.toBeInTheDocument(),
    );
    const header = screen.getByRole("button", { name: "Add credentials" });
    expect(header).not.toBe(add);
    await waitFor(() => expect(header).toHaveFocus());

    const next = (
      await screen.findByText(
        "AWS account connected. Next: step 2, Connect your GitHub account.",
      )
    ).closest('[data-slot="callout"]');
    const go = within(next).getByRole("button", { name: "Continue setup" });
    expect(go).toHaveAttribute("data-variant", "secondary");
    vi.mocked(startConnect).mockClear();
    fireEvent.click(go);
    // Step 2 happens on GitHub, back to the Get started page afterwards.
    expect(startConnect).toHaveBeenCalledWith("/get-started");
  });

  // The explanation also teaches the place: where the current step is
  // done, where a done step is now. Seen only: the row's description stays.
  it("says in the explanation where a step is done, and where a done one is now", async () => {
    serve({ credentials: KEY, onboarding: { repoUrl: REPO } });
    renderGuide();

    const explain = async (title, number) => {
      fireEvent.pointerOver(await stepRow(title));
      const card = (await screen.findByText(`Step ${number} of 5`)).closest(
        '[data-slot="hover-card-content"]',
      );
      fireEvent.pointerOut(await stepRow(title));
      return card;
    };
    const current = await explain("Describe your environment", 3);
    expect(current.lastElementChild).toHaveTextContent(
      "In Environments, New environment",
    );
    await waitFor(() => expect(current).not.toBeInTheDocument());

    const aws = await explain("Connect your AWS account", 1);
    expect(aws.lastElementChild).toHaveTextContent(
      "You find it in Settings, Cloud credentials.",
    );
    await waitFor(() => expect(aws).not.toBeInTheDocument());

    const github = await explain("Connect your GitHub account", 2);
    expect(github.lastElementChild).toHaveTextContent(
      "Each environment's form picks or creates its repository.",
    );
    expect(
      await stepRow("Connect your GitHub account"),
    ).not.toHaveAccessibleDescription(/picks or creates/);
  });

  it("ends on Close and on a click elsewhere", async () => {
    serve({ credentials: KEY });
    layOut();
    const environments = [
      { id: "env-1", git_repository: { url: REPO }, last_push_status: null },
    ];
    renderGuide({
      environments,
      path: "/environments/env-1",
      page: (
        <>
          <button type="button" data-guide="push-button">
            Push to git
          </button>
          <p>Elsewhere</p>
        </>
      ),
    });

    const row = await clickStep("Send the code to your repository");
    fireEvent.click(
      within(await findHighlight("Click Push to git")).getByRole("button", {
        name: "Close",
      }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(row).toHaveFocus();

    fireEvent.click(row);
    await findHighlight("Click Push to git");
    // Working on the element itself keeps it.
    fireEvent.pointerDown(screen.getByRole("button", { name: "Push to git" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.pointerDown(screen.getByText("Elsewhere"));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("rings the current point only while the card is on screen", async () => {
    serve({ credentials: KEY });
    layOut();
    const environments = [
      { id: "env-1", git_repository: { url: REPO }, last_push_status: null },
    ];
    const page = (
      <button type="button" data-guide="push-button">
        Push to git
      </button>
    );
    const { unmount } = renderGuide({
      environments,
      path: "/environments/env-1",
      page,
    });

    const card = await findCard();
    await waitFor(() => ringsAt("push-button"));
    // Collapsed: no passive ring.
    fireEvent.click(within(card).getByRole("button", { name: /Get started/ }));
    await waitFor(() => expect(ring()).toBeNull());
    unmount();

    // The sidebar hidden: no passive ring either, while the point is there.
    renderGuide({
      environments,
      path: "/environments/env-1",
      page,
      sidebarOpen: false,
    });
    await waitFor(async () =>
      expect(currentRow(await findCard())).toHaveTextContent(
        "Click Push to git",
      ),
    );
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(ring()).toBeNull();
  });
});

describe("Setup guide in the shell", () => {
  function renderShell({ sidebarOpen }) {
    return render(
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={["/environments"]}>
              <OnboardingProvider environments={[]}>
                <SidebarProvider defaultOpen={sidebarOpen}>
                  <AppSidebar onSearch={() => {}} />
                  <AppTopBar />
                  <LocationProbe />
                  <GuideHost />
                </SidebarProvider>
              </OnboardingProvider>
            </MemoryRouter>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>,
    );
  }

  it("sits in the sidebar footer, above the user menu", async () => {
    serve({ credentials: KEY });
    renderShell({ sidebarOpen: true });

    const card = await findCard();
    const footer = document.querySelector('[data-slot="sidebar-footer"]');
    expect(footer).toContainElement(card);
    expect(footer.lastElementChild).not.toBe(card);
    // The sidebar shows the card; the top bar has no entry of its own.
    expect(
      screen.queryByRole("button", { name: /^Get started, / }),
    ).not.toBeInTheDocument();
  });

  // On a short screen the user menu below the card stays in reach: the
  // steps scroll inside a cap.
  it("caps the card's step list so the user menu stays on screen", async () => {
    serve({ credentials: KEY });
    renderShell({ sidebarOpen: true });

    const list = (await findCard()).querySelector("ol");
    expect(list).toHaveClass("max-h-[40svh]", "overflow-y-auto");
  });

  it("opens the current step from the top bar while the sidebar is hidden", async () => {
    serve({ credentials: KEY });
    renderShell({ sidebarOpen: false });

    fireEvent.click(
      await screen.findByRole("button", { name: "Get started, 1 of 5 done" }),
    );
    const popover = await screen.findByRole("dialog", { name: "Get started" });
    expect(popover).toHaveTextContent("20% done");
    expect(popover.querySelector('[aria-current="step"]')).toHaveAccessibleName(
      "Connect your GitHub account",
    );
    expect(
      within(popover).getByRole("link", { name: "View all steps" }),
    ).toHaveAttribute("href", "/get-started");
  });

  it("lists every step in the top bar's popover, and a row shows the way", async () => {
    serve({ credentials: KEY });
    renderShell({ sidebarOpen: false });
    const entry = await screen.findByRole("button", {
      name: "Get started, 1 of 5 done",
    });

    fireEvent.click(entry);
    const popover = await screen.findByRole("dialog", { name: "Get started" });
    expect(
      within(popover)
        .getAllByRole("listitem")
        .map((item) => within(item).getByRole("button").textContent.trim()),
    ).toEqual([
      "Connect your AWS account",
      "Connect your GitHub account",
      "Describe your environment",
      "Send the code to your repository",
      "Start the deployment",
    ]);
    const row = within(popover).getByRole("button", {
      name: /Describe your environment/,
    });
    fireEvent.pointerOver(row);
    expect(await screen.findByText("Step 3 of 5")).toBeInTheDocument();

    // Step 2 is the current one: step 3 waits for it, so its row opens the
    // Get started page on it.
    fireEvent.click(row);
    await waitFor(() => expect(popover).not.toBeInTheDocument());
    expect(screen.getByTestId("location")).toHaveTextContent("/get-started");
    // The focus waits on the entry the popover came from.
    expect(entry).toHaveFocus();
  });

  it("locks the waiting steps in the top bar's list too", async () => {
    serve();
    renderShell({ sidebarOpen: false });

    fireEvent.click(
      await screen.findByRole("button", { name: "Get started, 0 of 5 done" }),
    );
    const popover = await screen.findByRole("dialog", { name: "Get started" });
    const rows = within(popover)
      .getAllByRole("listitem")
      .map((item) => within(item).getByRole("button"));
    expect(
      rows.map((row) =>
        Boolean(row.querySelector('[data-slot="step-locked"]')),
      ),
    ).toEqual([false, true, true, true, true]);
    expect(within(rows[4]).getByText("Start the deployment")).toHaveClass(
      "text-muted-foreground",
    );
    expect(rows[4]).toHaveAccessibleDescription(
      /Do step 1 first: Connect your AWS account\.$/,
    );
  });

  // Below md the card is in a sheet that closes when a row is tapped: the
  // highlight the row started gives the focus to the top bar's entry, not to
  // the row that went away with the sheet.
  describe("on a phone", () => {
    const desktopWidth = window.innerWidth;
    beforeEach(() => {
      window.innerWidth = 390;
    });
    afterEach(() => {
      window.innerWidth = desktopWidth;
    });

    it("gives the focus to the top bar's entry when the AWS highlight ends", async () => {
      serve();
      renderShell({ sidebarOpen: true });
      const entry = await screen.findByRole("button", {
        name: "Get started, 0 of 5 done",
      });
      fireEvent.click(screen.getByRole("button", { name: "Show sidebar" }));
      const sheet = await screen.findByRole("dialog");
      const row = within(sheet).getByRole("button", {
        name: /Connect your AWS account/,
      });
      row.focus();
      fireEvent.click(row);

      // No Settings page here: the card says what to click without a ring.
      const aws = await findHighlight("Click Add credentials", {
        timeout: 3000,
      });
      expect(screen.getByTestId("location")).toHaveTextContent(
        "/settings/cloud-credentials",
      );
      await waitFor(() => expect(row).not.toBeInTheDocument());
      fireEvent.keyDown(aws, { key: "Escape" });
      await waitFor(() =>
        expect(
          screen.queryByRole("dialog", { name: "Click Add credentials" }),
        ).toBeNull(),
      );
      await waitFor(() => expect(entry).toHaveFocus());
    });
  });
});
