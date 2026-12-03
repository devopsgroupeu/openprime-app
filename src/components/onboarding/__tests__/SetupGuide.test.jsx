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
import GuideHost from "../GuideHost";
import GuideSidebarCard from "../GuideSidebarCard";

// The setup guide (OP-283): its card in the sidebar, a step's popover and the
// host the shell mounts once (spotlight, AWS dialog, deploy guide). Main's
// GuideDock tests, on the new structure: the dock's panel is the card plus a
// step's popover.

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
} = {}) {
  // The shell puts the card in its sidebar (SidebarProvider, which also gives
  // every page its TooltipProvider) and mounts GuideHost once; here the test
  // does.
  return render(
    <ThemeProvider>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <OnboardingProvider environments={environments} available={available}>
            <SidebarProvider>
              <Routes>
                <Route
                  path="*"
                  element={
                    <>
                      {page}
                      <LocationProbe />
                    </>
                  }
                />
              </Routes>
              <GuideSidebarCard />
              <GuideHost />
            </SidebarProvider>
          </OnboardingProvider>
        </MemoryRouter>
      </ToastProvider>
    </ThemeProvider>,
  );
}

const findCard = () => screen.findByRole("region", { name: "Get started" });
// The row of the step the guide is at; its second line is the current point
// on this page. Read through the DOM: behind a modal dialog the card is
// aria-hidden but still ticks.
const currentRow = (card) => card.querySelector('[aria-current="step"]');
// Opens a step's popover from its row in the card.
async function openStep(title) {
  fireEvent.click(
    within(await findCard()).getByRole("button", { name: new RegExp(title) }),
  );
  return screen.findByRole("dialog", { name: new RegExp(title) });
}
// The current point in a step's popover.
const currentPoint = (popover) =>
  within(popover)
    .getAllByRole("listitem")
    .find(
      (item) =>
        item.getAttribute("aria-current") === "step" &&
        !item.querySelector("ol"),
    );

describe("Setup guide", () => {
  it("starts a new user at connecting AWS, with nothing done", async () => {
    serve();
    renderGuide();

    const card = await findCard();
    expect(card).toHaveTextContent("0% done");
    expect(currentRow(card)).toHaveTextContent("Connect your AWS account");
    const popover = await openStep("Connect your AWS account");
    expect(popover).toHaveTextContent("Step 1 of 5");
    expect(
      within(popover).getByRole("heading", {
        name: "Connect your AWS account",
      }),
    ).toBeInTheDocument();
  });

  it("opens the AWS dialog itself and follows its three parts", async () => {
    serve();
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
    });
    renderGuide();
    const card = await findCard();

    const popover = await openStep("Connect your AWS account");
    fireEvent.click(
      within(popover).getByRole("button", { name: "Connect AWS" }),
    );
    expect(
      await screen.findByRole("dialog", { name: "Connect your AWS account" }),
    ).toBeInTheDocument();
    // The popover makes way for the dialog, which is modal: the card ticks
    // behind it but is out of reach.
    expect(popover).not.toBeInTheDocument();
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

  // Every overlay returns focus to its opener: the dialog a popover opened
  // returns it to the step's row, not to the popover that made way for it.
  it("gives the focus back to the step's row when the AWS dialog closes", async () => {
    serve();
    renderGuide();
    const row = within(await findCard()).getByRole("button", {
      name: /Connect your AWS account/,
    });

    row.focus();
    fireEvent.click(row);
    const popover = await screen.findByRole("dialog", {
      name: /Connect your AWS account/,
    });
    fireEvent.click(
      within(popover).getByRole("button", { name: "Connect AWS" }),
    );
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
    });

    expect(await findCard()).toHaveTextContent("80% done");
    const popover = await openStep("Start the deployment");
    fireEvent.click(
      within(popover).getByRole("button", { name: "Mark as done" }),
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

    fireEvent.click(
      within(await openStep("Connect your AWS account")).getByRole("button", {
        name: "Connect AWS",
      }),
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

    fireEvent.click(
      within(await openStep("Start the deployment")).getByRole("button", {
        name: "Show me how",
      }),
    );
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

    fireEvent.click(
      within(await openStep("Start the deployment")).getByRole("button", {
        name: "Show me how",
      }),
    );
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

    const popover = await openStep("Create an empty repository on GitHub");
    fireEvent.change(
      within(popover).getByLabelText(
        /Created it\? Paste the address from your browser/,
      ),
      { target: { value: "https://github.com/acme/infra" } },
    );
    fireEvent.click(within(popover).getByRole("button", { name: "Continue" }));

    await waitFor(() =>
      expect(currentRow(card)).toHaveTextContent("Describe your environment"),
    );
    expect(within(card).getByRole("status")).toHaveTextContent(
      "Repository ready.",
    );
    expect(saved).toEqual([{ onboarding: { repoUrl: REPO } }]);
  });

  it("says what to copy when the pasted text is not an address", async () => {
    serve({ credentials: KEY });
    renderGuide();
    const card = await findCard();

    const popover = await openStep("Create an empty repository on GitHub");
    fireEvent.change(
      within(popover).getByLabelText(
        /Created it\? Paste the address from your browser/,
      ),
      { target: { value: "infra" } },
    );
    fireEvent.click(within(popover).getByRole("button", { name: "Continue" }));

    expect(within(popover).getByRole("alert")).toHaveTextContent(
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

    const popover = await openStep("Describe your environment");
    expect(
      await within(popover).findByText(
        "One form in 3 parts. You are in part 1: Basic Configuration.",
      ),
    ).toBeInTheDocument();
    expect(currentPoint(popover)).toHaveTextContent(
      "Paste your repository address",
    );
    expect(
      within(popover).queryByRole("button", { name: "Create environment" }),
    ).not.toBeInTheDocument();
    // The card keeps the current point in view.
    expect(currentRow(await findCard())).toHaveTextContent(
      "Paste your repository address",
    );
  });

  it("after the key is copied, links to the repository's deploy keys page", async () => {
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
            repoUrl: REPO,
            keyCopied: true,
          }}
        />
      ),
    });

    const popover = await openStep("Describe your environment");
    await waitFor(() =>
      expect(currentPoint(popover)).toHaveTextContent("Add it on GitHub"),
    );
    const link = within(popover).getByRole("link", {
      name: "Open deploy keys",
    });
    expect(link).toHaveAttribute(
      "href",
      "https://github.com/acme/infra/settings/keys/new",
    );
    // Without write access every push is refused.
    expect(within(popover).getByText("Tick Allow write access.")).toBeVisible();

    fireEvent.click(link);

    await waitFor(() =>
      expect(currentPoint(popover)).toHaveTextContent(
        "Click Create environment",
      ),
    );
    // Still there if the tab was closed by mistake.
    expect(
      within(popover).getByRole("link", { name: "Open again" }),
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

    const popover = await openStep("Describe your environment");
    expect(
      await within(popover).findByText(
        "This is in part 1 of the form. Click Back to go there.",
      ),
    ).toBeInTheDocument();
  });

  it("leads to the environment to push, and there points at Push to Git", async () => {
    serve({ credentials: KEY });
    const environments = [
      { id: "env-1", git_repository: { url: REPO }, last_push_status: null },
    ];
    renderGuide({ environments });

    const popover = await openStep("Send the code to your repository");
    fireEvent.click(
      within(popover).getByRole("button", { name: "Open environment" }),
    );

    expect(screen.getByTestId("location")).toHaveTextContent(
      "/environments/env-1",
    );
    await waitFor(() => expect(popover).not.toBeInTheDocument());
    const again = await openStep("Send the code to your repository");
    await waitFor(() =>
      expect(currentPoint(again)).toHaveTextContent("Click Push to git"),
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

    const popover = await openStep("Send the code to your repository");
    const show = within(popover).getByRole("button", {
      name: "Show me where",
    });
    await waitFor(() => expect(show).toBeEnabled());
    fireEvent.click(show);

    // The popover makes way for the ring and its callout.
    await waitFor(() => expect(popover).not.toBeInTheDocument());
    const callout = await screen.findByRole("dialog", {
      name: "Click Push to git",
    });
    expect(callout).toHaveTextContent(
      "OpenPrime writes the code and sends it to your repository.",
    );
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("cannot show a field that is not on the page", async () => {
    serve({ credentials: KEY });
    renderGuide({
      environments: [
        { id: "env-1", git_repository: { url: REPO }, last_push_status: null },
      ],
      path: "/environments/env-1",
    });

    const popover = await openStep("Send the code to your repository");
    expect(
      await within(popover).findByRole("button", { name: "Show me where" }),
    ).toBeDisabled();
  });

  it("stays away while the environment list failed to load", async () => {
    serve();
    renderGuide({ available: false });

    await waitFor(() => expect(saved).toEqual([]));
    expect(
      screen.queryByRole("region", { name: "Get started" }),
    ).not.toBeInTheDocument();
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

    // A done step's popover says what was done.
    const popover = await openStep("Connect your AWS account");
    expect(popover).toHaveTextContent("AWS account connected.");
    expect(
      within(popover).queryByRole("button", { name: "Connect AWS" }),
    ).not.toBeInTheDocument();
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

  it("opens the current step from the top bar while the sidebar is hidden", async () => {
    serve({ credentials: KEY });
    renderShell({ sidebarOpen: false });

    fireEvent.click(
      await screen.findByRole("button", { name: "Get started, 1 of 5 done" }),
    );
    const popover = await screen.findByRole("dialog", {
      name: /Create an empty repository on GitHub/,
    });
    expect(popover).toHaveTextContent("Step 2 of 5");
    expect(
      within(popover).getByRole("link", { name: "View all steps" }),
    ).toHaveAttribute("href", "/get-started");
  });
});
