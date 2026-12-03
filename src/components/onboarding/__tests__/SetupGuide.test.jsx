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
import GuideHost from "../GuideHost";
import GuideSidebarCard from "../GuideSidebarCard";

// The setup guide (OP-283): its card in the sidebar, the host the shell
// mounts once (spotlight, AWS dialog, deploy guide) and the Get started page
// with every step's body. Main's GuideDock tests, on the new structure:
// hovering a step's row explains it, clicking it shows the way (a dialog, or
// the page and the highlight there), and the step bodies live on the page.

const REPO = "git@github.com:acme/infra.git";
const KEY = [{ id: "cred-1", provider: "aws" }];

// What the account holds, and every preferences save the guide makes.
let saved;
function serve({ credentials = [], onboarding } = {}) {
  saved = [];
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
  // The shell puts the card in its sidebar (SidebarProvider, which also gives
  // every page its TooltipProvider), routes /get-started to its page and
  // mounts GuideHost once; here the test does.
  return render(
    <ThemeProvider>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <OnboardingProvider environments={environments} available={available}>
            <SidebarProvider defaultOpen={sidebarOpen}>
              <Routes>
                <Route path="/get-started" element={<GetStartedPage />} />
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
  "wizard-repo-url",
  "wizard-public-key",
  "wizard-deploy-keys-link",
  "wizard-next",
  "push-button",
  "edit-button",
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
// The ring hugs the element it marks, 2 px around it.
const ring = () => document.querySelector('[data-slot="guide-ring"]');
const ringsAt = (target) =>
  expect(ring()).toHaveStyle({ top: `${topOf(target) - 2}px` });

// The wizard's fields the guide points at, as the page would have them.
const WIZARD_FIELDS = (
  <>
    <input aria-label="Name" data-guide="wizard-name" />
    <button type="button" data-guide="wizard-create-backend">
      Create backend
    </button>
    <input aria-label="Repository" data-guide="wizard-repo-url" />
    <button type="button" data-guide="wizard-public-key">
      Copy public key
    </button>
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
  const steps = await screen.findByRole("region", { name: "Set up OpenPrime" });
  return within(steps)
    .getByRole("button", { name: new RegExp(title) })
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

  it("opens the AWS dialog itself and follows its three parts", async () => {
    serve();
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
    });
    renderGuide();
    const card = await findCard();

    // The step's row is its Connect AWS.
    await clickStep("Connect your AWS account");
    expect(
      await screen.findByRole("dialog", { name: "Connect your AWS account" }),
    ).toBeInTheDocument();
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

  // Every overlay returns focus to its opener: the dialog a row opened
  // returns it to the step's row.
  it("gives the focus back to the step's row when the AWS dialog closes", async () => {
    serve();
    renderGuide();
    const row = await stepRow("Connect your AWS account");

    row.focus();
    fireEvent.click(row);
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
    await waitFor(() => expect(row).toHaveFocus());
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
      expect(saved).toEqual([{ onboarding: { deployed: true } }]),
    );
    expect(
      screen.queryByRole("region", { name: "Get started" }),
    ).not.toBeInTheDocument();
    expect(
      await screen.findByText("Your first environment is set up."),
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

    await clickStep("Connect your AWS account");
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
      expect(saved).toEqual([{ onboarding: { deployed: true } }]),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Get started" }),
    ).not.toBeInTheDocument();
  });

  it("moves on once the new repository's address is pasted", async () => {
    serve({ credentials: KEY });
    renderGuide();
    const card = await findCard();

    // The step's row leads to its form on the Get started page.
    await clickStep("Create an empty repository on GitHub");
    const step = await pageStep("Create an empty repository on GitHub");
    fireEvent.change(
      within(step).getByLabelText(
        /Created it\? Paste the address from your browser/,
      ),
      { target: { value: "https://github.com/acme/infra" } },
    );
    fireEvent.click(within(step).getByRole("button", { name: "Continue" }));

    await waitFor(() =>
      expect(currentRow(card)).toHaveTextContent("Describe your environment"),
    );
    expect(card).toHaveTextContent("Repository ready. Next step below.");
    // Read out from GuideHost, which is there on every screen.
    expect(announced()).toContain(
      "Repository ready. Next step: Describe your environment.",
    );
    expect(saved).toEqual([{ onboarding: { repoUrl: REPO } }]);
  });

  // Collapsed there are no steps below: the card says nothing, the tick is
  // still read out.
  it("announces a tick without a line in the collapsed card", async () => {
    serve({ credentials: KEY, onboarding: { collapsed: true } });
    renderGuide({ path: "/get-started" });
    const card = await findCard();

    const step = await pageStep("Create an empty repository on GitHub");
    fireEvent.change(
      within(step).getByLabelText(
        /Created it\? Paste the address from your browser/,
      ),
      { target: { value: "https://github.com/acme/infra" } },
    );
    fireEvent.click(within(step).getByRole("button", { name: "Continue" }));

    await waitFor(() =>
      expect(announced()).toContain(
        "Repository ready. Next step: Describe your environment.",
      ),
    );
    expect(card).not.toHaveTextContent("Next step below.");
  });

  it("says what to copy when the pasted text is not an address", async () => {
    serve({ credentials: KEY });
    renderGuide();
    const card = await findCard();

    await clickStep("Create an empty repository on GitHub");
    const step = await pageStep("Create an empty repository on GitHub");
    fireEvent.change(
      within(step).getByLabelText(
        /Created it\? Paste the address from your browser/,
      ),
      { target: { value: "infra" } },
    );
    fireEvent.click(within(step).getByRole("button", { name: "Continue" }));

    expect(within(step).getByRole("alert")).toHaveTextContent(
      "That is not a repository address.",
    );
    expect(currentRow(card)).toHaveTextContent(
      "Create an empty repository on GitHub",
    );
    expect(saved).toEqual([]);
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
      expect(currentRow(card)).toHaveTextContent(
        "Paste your repository address",
      ),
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

  it("after the key is copied, links to the repository's deploy keys page", async () => {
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
              name: "prod",
              backendReady: true,
              repoUrl: REPO,
              keyCopied: true,
            }}
          />
          <a href="#keys" data-guide="wizard-deploy-keys-link">
            Open deploy keys for acme/infra
          </a>
          <button type="button" data-guide="wizard-next">
            Continue
          </button>
        </>
      ),
    });

    const card = await findCard();
    await waitFor(() =>
      expect(currentRow(card)).toHaveTextContent("Add it on GitHub"),
    );
    await clickStep("Describe your environment");
    const highlight = await findHighlight("Add it on GitHub");
    const link = within(highlight).getByRole("link", {
      name: "Open deploy keys",
    });
    expect(link).toHaveAttribute(
      "href",
      "https://github.com/acme/infra/settings/keys/new",
    );
    // Without write access every push is refused.
    expect(highlight).toHaveTextContent(/tick Allow write access/);

    fireEvent.click(link);

    await waitFor(() =>
      expect(currentRow(card)).toHaveTextContent("Click Create environment"),
    );
    // The highlight stays on the point it showed, now done, until Next.
    expect(within(highlight).getByRole("img", { name: "Done" })).toBeVisible();
    // Still there if the tab was closed by mistake.
    expect(
      within(highlight).getByRole("link", { name: "Open again" }),
    ).toHaveAttribute(
      "href",
      "https://github.com/acme/infra/settings/keys/new",
    );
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
    const row = await stepRow("Create an empty repository on GitHub");
    const description =
      "Your infrastructure code will live there. Create it empty and private.";
    // Everything the card says: the description and the step's note.
    expect(row).toHaveAccessibleDescription(
      `${description} Already have one? Paste its address instead. Files with the same name, such as README.md, get replaced.`,
    );

    fireEvent.pointerOver(row);
    const explained = (await screen.findByText("Step 2 of 5")).closest(
      '[data-slot="hover-card-content"]',
    );
    expect(explained).toHaveTextContent("Create an empty repository on GitHub");
    expect(explained).toHaveTextContent(description);
    expect(explained).toHaveTextContent(/Already have one\? Paste its address/);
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

  it("takes step 2 to its address field on the Get started page", async () => {
    serve({ credentials: KEY });
    layOut();
    renderGuide();

    await clickStep("Create an empty repository on GitHub");

    expect(screen.getByTestId("location")).toHaveTextContent("/get-started");
    const step = await pageStep("Create an empty repository on GitHub");
    expect(
      within(step).getByRole("button", {
        name: /Create an empty repository on GitHub/,
      }),
    ).toHaveAttribute("aria-expanded", "true");
    const highlight = await findHighlight(
      "Create an empty repository on GitHub",
    );
    expect(highlight).toHaveTextContent(
      "Your infrastructure code will live there.",
    );
    expect(highlight).toHaveTextContent(/Already have one\? Paste its address/);
    expect(
      within(highlight).getByRole("link", { name: /Open GitHub/ }),
    ).toHaveAttribute("href", "https://github.com/new");
    expect(
      within(step).getByLabelText(
        /Created it\? Paste the address from your browser/,
      ),
    ).toHaveAttribute("data-guide", "repo-address");
    ringsAt("repo-address");
    expect(highlight).toContainElement(document.activeElement);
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
      environments: [
        { id: "env-2", last_push_status: null },
        { id: "env-7", git_repository: { url: REPO }, last_push_status: null },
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
    await waitFor(async () =>
      expect(currentRow(await findCard())).toHaveTextContent(
        "Add a repository",
      ),
    );

    await clickStep("Send the code to your repository");

    expect(screen.getByTestId("location")).toHaveTextContent(
      "/environments/env-7",
    );
    expect(await findHighlight("Click Push to git")).toBeInTheDocument();
    ringsAt("push-button");
  });

  it("opens the dialogs of steps 1 and 5 without a highlight", async () => {
    const pushed = [
      {
        id: "env-1",
        git_repository: { url: REPO },
        last_push_status: "succeeded",
      },
    ];
    serve();
    const { unmount } = renderGuide({ environments: pushed });

    await clickStep("Connect your AWS account");
    const aws = await screen.findByRole("dialog", {
      name: "Connect your AWS account",
    });
    expect(screen.getAllByRole("dialog")).toEqual([aws]);
    expect(screen.getByTestId("location")).toHaveTextContent("/environments");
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
      ["Paste your repository address", "wizard-repo-url"],
      ["Copy the key", "wizard-public-key"],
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
      "Create an empty repository on GitHub",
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
      "Create an empty repository on GitHub",
      "Describe your environment",
      "Send the code to your repository",
      "Start the deployment",
    ]);
    const row = within(popover).getByRole("button", {
      name: /Describe your environment/,
    });
    fireEvent.pointerOver(row);
    expect(await screen.findByText("Step 3 of 5")).toBeInTheDocument();

    fireEvent.click(row);
    await waitFor(() => expect(popover).not.toBeInTheDocument());
    expect(screen.getByTestId("location")).toHaveTextContent(
      "/environments/create",
    );
    // The focus waits on the entry the popover came from.
    expect(entry).toHaveFocus();
  });

  // Below md the card is in a sheet that closes when a row is tapped: the
  // dialog the row opened gives the focus to the top bar's entry, not to the
  // row that went away with the sheet.
  describe("on a phone", () => {
    const desktopWidth = window.innerWidth;
    beforeEach(() => {
      window.innerWidth = 390;
    });
    afterEach(() => {
      window.innerWidth = desktopWidth;
    });

    it("gives the focus to the top bar's entry when the AWS dialog closes", async () => {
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

      const aws = await screen.findByRole("dialog", {
        name: "Connect your AWS account",
      });
      await waitFor(() => expect(row).not.toBeInTheDocument());
      fireEvent.keyDown(aws, { key: "Escape" });
      await waitFor(() =>
        expect(
          screen.queryByRole("dialog", { name: "Connect your AWS account" }),
        ).toBeNull(),
      );
      await waitFor(() => expect(entry).toHaveFocus());
    });
  });
});
