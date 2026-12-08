import {
  act,
  render,
  screen,
  waitFor,
  fireEvent,
  within,
} from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { Link, MemoryRouter, Routes, Route } from "react-router";
import { vi } from "vitest";
import { environments } from "../../mocks/fixtures";
import { server } from "../../mocks/server";
import { ThemeProvider } from "../../contexts/ThemeContext";
import { ToastProvider } from "../../contexts/ToastContext";
import { AuthProvider } from "../../contexts/AuthContext";
import { TooltipProvider } from "@/components/ui/tooltip";
import WizardPage from "../WizardPage";
import AppLayout from "../layout/AppLayout";
import authService from "../../services/authService";
import { generateSshKeyPair } from "../../utils/sshKeyPair";
import { createEmptyEnvironment } from "../../config/environmentsConfig";
import aiSymbol from "@/assets/openprime-ai-symbol-color.svg";

vi.mock("../../utils/sshKeyPair", () => ({ generateSshKeyPair: vi.fn() }));

// WizardPage is a page of the app shell (AppLayout, as in App): it needs
// Theme (toasts)/Auth, Toast, Tooltip and a router (useParams/useNavigate). In
// mock mode AuthProvider auto-authenticates. The two plain routes show where
// Cancel goes. One wizard element on both wizard routes, as the router reuses
// it; `outside` renders next to the routes (a test's own links).
function renderAt(
  path,
  { onCreateEnvironment, onUpdateEnvironment, outside = null } = {},
) {
  const wizard = (
    <WizardPage
      onCreateEnvironment={onCreateEnvironment ?? vi.fn()}
      onUpdateEnvironment={onUpdateEnvironment ?? vi.fn()}
    />
  );
  return render(
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <TooltipProvider>
            <MemoryRouter initialEntries={[path]}>
              <Routes>
                <Route element={<AppLayout environments={environments} />}>
                  <Route path="/environments/create" element={wizard} />
                  <Route path="/environments/:id/edit" element={wizard} />
                  <Route
                    path="/environments"
                    element={<p>Environment list</p>}
                  />
                  <Route
                    path="/environments/:id"
                    element={<p>Environment detail</p>}
                  />
                  <Route path="/settings/:tab" element={<p>Settings</p>} />
                </Route>
              </Routes>
              {outside}
            </MemoryRouter>
          </TooltipProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>,
  );
}

const renderWizard = () => renderAt("/environments/create");

// Create mode with a caller-supplied onCreateEnvironment, so the submitted
// payload can be asserted.
const renderWizardCreate = (onCreateEnvironment) =>
  renderAt("/environments/create", { onCreateEnvironment });

// Edit mode: MSW serves the snake_case fixture from src/mocks/fixtures.js at
// GET /environments/env-001, exactly as the real API does.
const renderWizardEdit = (onUpdateEnvironment) =>
  renderAt("/environments/env-001/edit", { onUpdateEnvironment });

// The step's h1 names the step the wizard is on.
const stepHeading = (name) => screen.findByRole("heading", { level: 1, name });

describe("WizardPage", () => {
  it("submits the generated private key, never the public key", async () => {
    localStorage.clear();
    const pair = {
      privateKey: "test-private-key-material",
      publicKey: "ssh-rsa test-public-key-material",
    };
    generateSshKeyPair.mockResolvedValue(pair);
    const onCreateEnvironment = vi.fn().mockResolvedValue({ id: "env-new" });
    renderWizardCreate(onCreateEnvironment);
    await stepHeading("Basics");
    fireEvent.change(screen.getByPlaceholderText("e.g. production"), {
      target: { value: "key-test" },
    });
    fireEvent.click(screen.getByRole("switch", { name: /git repository/i }));
    fireEvent.change(
      screen.getByPlaceholderText("git@github.com:org/repo.git"),
      {
        target: { value: "git@github.com:example/infra.git" },
      },
    );
    // Radix tabs activate on mouse down.
    fireEvent.mouseDown(
      screen.getByRole("tab", { name: "Generate in browser" }),
    );
    await screen.findByText("This generated key is selected for saving.");
    for (let step = 0; step < 3; step += 1) {
      const next = screen.queryByRole("button", { name: /Continue/i });
      if (!next) break;
      fireEvent.click(next);
    }
    fireEvent.click(
      screen.getByRole("button", { name: /Create Environment/i }),
    );
    await waitFor(() => expect(onCreateEnvironment).toHaveBeenCalledTimes(1));
    const payload = onCreateEnvironment.mock.calls[0][0];
    expect(payload.gitRepository.sshKey).toBe(pair.privateKey);
    expect(payload.gitRepository).not.toHaveProperty("publicKey");
    expect(JSON.stringify(payload)).not.toContain(pair.publicKey);
    // The first and coldest test of the file: room for a loaded machine.
  }, 15000);

  it("renders the wizard chrome (top bar, stepper, step content, footer) in create mode", async () => {
    renderWizard();

    // Stepper (WizardStepSidebar + stepDefs); the current step is marked.
    const stepper = await screen.findByRole("navigation", { name: "Steps" });
    expect(within(stepper).getByText("Basics")).toBeInTheDocument();
    expect(within(stepper).getByText("Services")).toBeInTheDocument();
    expect(within(stepper).getByText("Review")).toBeInTheDocument();
    expect(
      within(stepper).getByText("Basics").closest("[aria-current]"),
    ).toHaveAttribute("aria-current", "step");

    // Top bar: breadcrumbs and Cancel.
    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(crumbs).getByText("New environment")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();

    // The step title is the h1; step-1 content (BasicConfigStep) below it.
    expect(await stepHeading("Basics")).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toBeInTheDocument();

    // Footer: no Back on step 1, Continue.
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
    expect(
      screen.getByRole("button", { name: /Continue/i }),
    ).toBeInTheDocument();
  });

  // The base layout of every signed-in page: the sidebar stays, the shell's
  // top bar names the task, only the content area is the wizard.
  it("renders inside the app shell", async () => {
    renderWizard();
    await stepHeading("Basics");

    const nav = screen.getByRole("navigation", { name: "Main navigation" });
    expect(
      within(nav).getByRole("link", { name: "Environments" }),
    ).toHaveAttribute("href", "/environments");
    expect(
      within(nav).getByRole("link", { name: "New environment" }),
    ).toHaveAttribute("aria-current", "page");
    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(
      within(crumbs).getByRole("link", { name: "Environments" }),
    ).toHaveAttribute("href", "/environments");
    expect(within(crumbs).getByText("New environment")).toHaveAttribute(
      "aria-current",
      "page",
    );
    // One Aura per screen: the wizard's own, no floating launcher.
    expect(screen.queryByRole("button", { name: "Ask Aura" })).toBeNull();
    expect(screen.getAllByRole("main")).toHaveLength(1);
  });

  // The wizard's own frame (stepper, step column, footer), not a page's: the
  // columns do not move when the environment arrives.
  it("shows the wizard frame in one busy region while an edit loads", async () => {
    let answer;
    server.use(
      http.get(
        "*/environments/env-001",
        () => new Promise((resolve) => (answer = resolve)),
      ),
    );
    renderWizardEdit(vi.fn());

    const skeleton = await screen.findByRole("status", {
      name: "Loading environment",
    });
    expect(skeleton).toHaveAttribute("aria-busy", "true");
    expect(document.querySelectorAll('[aria-busy="true"]')).toHaveLength(1);
    expect(skeleton.querySelector("footer")).not.toBeNull();

    await waitFor(() => expect(answer).toBeDefined());
    answer(HttpResponse.json(environments[0]));
    await stepHeading("Services");
    expect(document.querySelector('[aria-busy="true"]')).toBeNull();
  });

  it("names the environment it edits in the shell's breadcrumbs", async () => {
    renderWizardEdit(vi.fn());
    await stepHeading("Services");

    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(
      within(crumbs).getByRole("link", { name: "demo-prod" }),
    ).toHaveAttribute("href", "/environments/env-001");
    expect(within(crumbs).getByText("Edit")).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.queryByRole("button", { name: "Ask Aura" })).toBeNull();
  });

  it("skips the top bar to the step content, like the app shell", async () => {
    renderWizard();
    await stepHeading("Basics");

    expect(
      screen.getAllByRole("link", { name: "Skip to content" }),
    ).toHaveLength(1);
    const skip = screen.getByRole("link", { name: "Skip to content" });
    expect(skip).toHaveAttribute("href", "#main");
    const main = screen.getByRole("main");
    expect(main).toHaveAttribute("id", "main");
    // Focusable, so the skip moves keyboard focus past the top bar.
    expect(main).toHaveAttribute("tabindex", "-1");
    expect(main).toContainElement(
      screen.getByRole("heading", { level: 1, name: "Basics" }),
    );
  });

  it("keeps Continue enabled and points at the first invalid field instead of a toast", async () => {
    localStorage.clear();
    renderWizardCreate(vi.fn());
    await stepHeading("Basics");

    const next = screen.getByRole("button", { name: /Continue/i });
    expect(next).toBeEnabled();
    fireEvent.click(next);

    const name = screen.getByLabelText("Name");
    expect(name).toHaveAttribute("aria-invalid", "true");
    expect(name).toHaveAccessibleDescription(
      "Enter a name for this environment.",
    );
    expect(screen.getByLabelText("Resource prefix")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await waitFor(() => expect(name).toHaveFocus());
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Basics",
    );
    expect(screen.queryByText(/Validation Error/i)).toBeNull();

    // Fixing the field clears its error.
    fireEvent.change(name, { target: { value: "prod" } });
    expect(name).not.toHaveAttribute("aria-invalid");
  });

  it("flags an emptied Basics step and sends Create back to its fields", async () => {
    localStorage.clear();
    const onCreateEnvironment = vi.fn();
    renderWizardCreate(onCreateEnvironment);
    fireEvent.change(await screen.findByPlaceholderText("e.g. production"), {
      target: { value: "prod" },
    });
    const toLastStep = async () => {
      while (!screen.queryByRole("button", { name: /Create environment/i })) {
        fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
        await waitFor(() =>
          expect(
            screen.queryByRole("button", { name: /Continue/i }) ||
              screen.queryByRole("button", { name: /Create environment/i }),
          ).toBeInTheDocument(),
        );
      }
    };
    await toLastStep();

    // Back to Basics through the stepper, empty the name, jump forward again.
    const stepper = screen.getByRole("navigation", { name: "Steps" });
    fireEvent.click(within(stepper).getByRole("button", { name: /Basics/ }));
    await stepHeading("Basics");
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "" } });
    fireEvent.click(within(stepper).getByRole("button", { name: /Services/ }));
    await stepHeading("Services");
    expect(within(stepper).getByText("Needs attention")).toBeInTheDocument();

    await toLastStep();
    fireEvent.click(
      screen.getByRole("button", { name: /Create environment/i }),
    );

    await stepHeading("Basics");
    await waitFor(() => expect(screen.getByLabelText("Name")).toHaveFocus());
    expect(onCreateEnvironment).not.toHaveBeenCalled();
  });

  // As on main, a switched-on section with its required field empty does
  // not block: Review warns, and its Go to Basics points at the field.
  it("lets a switched-on git repository without a URL through and warns on Review", async () => {
    localStorage.clear();
    const onCreateEnvironment = vi.fn().mockResolvedValue({ id: "env-new" });
    renderWizardCreate(onCreateEnvironment);
    fireEvent.change(await screen.findByPlaceholderText("e.g. production"), {
      target: { value: "prod" },
    });
    fireEvent.click(screen.getByRole("switch", { name: /git repository/i }));
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    await stepHeading("Services");
    while (screen.queryByRole("button", { name: /Continue/i })) {
      fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    }
    await stepHeading("Review");
    const warning = screen.getByText("Delivery is incomplete.").parentElement;
    expect(warning).toHaveTextContent(
      "Push to git stays unavailable until you add the repository URL.",
    );
    expect(screen.queryByText("Basics needs attention.")).toBeNull();

    fireEvent.click(
      within(warning.closest('[data-slot="callout"]')).getByRole("button", {
        name: "Go to Basics",
      }),
    );
    await stepHeading("Basics");
    const url = screen.getByLabelText("Repository URL");
    expect(url).toHaveAttribute("aria-invalid", "true");
    expect(url).toHaveAccessibleDescription(
      "Enter the repository URL or switch this off.",
    );
    await waitFor(() => expect(url).toHaveFocus());

    while (screen.queryByRole("button", { name: /Continue/i })) {
      fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    }
    fireEvent.click(
      await screen.findByRole("button", { name: /Create environment/i }),
    );
    await waitFor(() => expect(onCreateEnvironment).toHaveBeenCalledTimes(1));
    expect(onCreateEnvironment.mock.calls[0][0].gitRepository).toMatchObject({
      enabled: true,
      url: "",
    });
  });

  it("lets a switched-on state backend without a bucket through and warns on Review", async () => {
    localStorage.clear();
    const onCreateEnvironment = vi.fn().mockResolvedValue({ id: "env-new" });
    renderWizardCreate(onCreateEnvironment);
    fireEvent.change(await screen.findByPlaceholderText("e.g. production"), {
      target: { value: "prod" },
    });
    fireEvent.click(screen.getByRole("switch", { name: /state backend/i }));
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    await stepHeading("Services");
    while (screen.queryByRole("button", { name: /Continue/i })) {
      fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    }
    await stepHeading("Review");
    const warning = screen.getByText("Delivery is incomplete.").parentElement;
    expect(warning).toHaveTextContent(
      "The state backend stays incomplete until you add a bucket or switch it off.",
    );

    fireEvent.click(
      within(warning.closest('[data-slot="callout"]')).getByRole("button", {
        name: "Go to Basics",
      }),
    );
    await stepHeading("Basics");
    const toggle = screen.getByRole("switch", { name: /state backend/i });
    expect(toggle).toHaveAttribute("aria-invalid", "true");
    expect(toggle).toHaveAccessibleDescription(
      "Add a state bucket or switch this off.",
    );
    await waitFor(() => expect(toggle).toHaveFocus());

    while (screen.queryByRole("button", { name: /Continue/i })) {
      fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    }
    fireEvent.click(
      await screen.findByRole("button", { name: /Create environment/i }),
    );
    await waitFor(() => expect(onCreateEnvironment).toHaveBeenCalledTimes(1));
    expect(onCreateEnvironment.mock.calls[0][0].terraformBackend).toMatchObject(
      { enabled: true, bucketName: "" },
    );
  });

  it("lets Continue on once the state backend is created", async () => {
    localStorage.clear();
    const onCreateEnvironment = vi.fn().mockResolvedValue({ id: "env-new" });
    renderWizardCreate(onCreateEnvironment);
    fireEvent.change(await screen.findByPlaceholderText("e.g. production"), {
      target: { value: "prod" },
    });
    fireEvent.change(await screen.findByLabelText("Credentials (optional)"), {
      target: { value: "cred-001" },
    });
    fireEvent.click(screen.getByRole("switch", { name: /state backend/i }));
    fireEvent.click(screen.getByRole("button", { name: "Create backend" }));
    expect(await screen.findByText("Backend created.")).toBeInTheDocument();

    for (let step = 0; step < 3; step += 1) {
      const next = screen.queryByRole("button", { name: /Continue/i });
      if (!next) break;
      fireEvent.click(next);
    }
    fireEvent.click(
      await screen.findByRole("button", { name: /Create environment/i }),
    );
    await waitFor(() => expect(onCreateEnvironment).toHaveBeenCalledTimes(1));
    expect(onCreateEnvironment.mock.calls[0][0].terraformBackend).toMatchObject(
      { enabled: true, bucketName: "123456789012-terraform-prod" },
    );
  });

  // One Basics error list: the domain gates Continue and Create like the rest.
  it("holds an invalid domain on Basics and sends Create back to it", async () => {
    localStorage.clear();
    const onCreateEnvironment = vi.fn();
    renderWizardCreate(onCreateEnvironment);
    fireEvent.change(await screen.findByPlaceholderText("e.g. production"), {
      target: { value: "prod" },
    });
    const domain = screen.getByPlaceholderText("e.g. example.com");
    fireEvent.change(domain, { target: { value: "localhost" } });
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));

    expect(domain).toHaveAttribute("aria-invalid", "true");
    await waitFor(() => expect(domain).toHaveFocus());
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Basics",
    );

    // Valid, on to Review; then break it again through the stepper.
    fireEvent.change(domain, { target: { value: "example.com" } });
    while (screen.queryByRole("button", { name: /Continue/i })) {
      fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    }
    await stepHeading("Review");
    const stepper = screen.getByRole("navigation", { name: "Steps" });
    fireEvent.click(within(stepper).getByRole("button", { name: /Basics/ }));
    await stepHeading("Basics");
    fireEvent.change(screen.getByPlaceholderText("e.g. example.com"), {
      target: { value: "localhost" },
    });
    fireEvent.click(within(stepper).getByRole("button", { name: /Services/ }));
    await stepHeading("Services");
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    await stepHeading("Review");
    expect(within(stepper).getByText("Needs attention")).toBeInTheDocument();
    expect(
      screen.getByText("Basics needs attention.").parentElement,
    ).toHaveTextContent("Domain must be a hostname such as example.com");

    fireEvent.click(
      screen.getByRole("button", { name: /Create environment/i }),
    );
    await stepHeading("Basics");
    await waitFor(() =>
      expect(screen.getByPlaceholderText("e.g. example.com")).toHaveFocus(),
    );
    expect(onCreateEnvironment).not.toHaveBeenCalled();
  });

  it("leaves create mode on Cancel and says the draft is kept", async () => {
    localStorage.clear();
    renderWizardCreate(vi.fn());
    await stepHeading("Basics");
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "prod" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(await screen.findByText("Environment list")).toBeInTheDocument();
    expect(
      screen.getByText("Draft saved. Resume it from New environment."),
    ).toBeInTheDocument();
    expect(localStorage.getItem("op-wizard-draft:mock-user-1")).toContain(
      '"name":"prod"',
    );
  });

  // The draft never stores the deploy key (wizardDraft stripSecrets).
  it("says on Cancel that the draft is kept without the deploy key", async () => {
    localStorage.clear();
    renderWizardCreate(vi.fn());
    await stepHeading("Basics");
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "prod" },
    });
    fireEvent.click(screen.getByRole("switch", { name: /git repository/i }));
    fireEvent.change(screen.getByLabelText("SSH private key (deploy key)"), {
      target: { value: "-----BEGIN OPENSSH PRIVATE KEY-----" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(await screen.findByText("Environment list")).toBeInTheDocument();
    expect(
      screen.getByText("Draft saved without the deploy key."),
    ).toBeInTheDocument();
    expect(localStorage.getItem("op-wizard-draft:mock-user-1")).not.toContain(
      "PRIVATE KEY",
    );
  });

  // As on main, the wizard does not read Settings > Preferences: a new
  // environment starts in the provider's default region (the mock user's
  // saved default is eu-west-1).
  it("starts on the provider's default region without reading preferences", async () => {
    localStorage.clear();
    const get = vi.spyOn(authService, "get");
    try {
      renderWizardCreate(vi.fn());
      await stepHeading("Basics");
      await screen.findByText(/aws-sandbox/);
      expect(screen.getByLabelText("Region")).toHaveValue("us-east-1");
      expect(
        get.mock.calls.some(([path]) => path === "/users/me/preferences"),
      ).toBe(false);
    } finally {
      get.mockRestore();
    }
  });

  describe("restored draft", () => {
    const restore = (draft) => {
      localStorage.clear();
      localStorage.setItem(
        "op-wizard-draft:mock-user-1",
        JSON.stringify({
          name: "half",
          globalPrefix: "half-",
          provider: "aws",
          region: "us-east-1",
          ...draft,
        }),
      );
      renderWizardCreate(vi.fn());
    };
    const startOver = () => screen.getByRole("button", { name: "Start over" });

    it("says so and starts over at once when it has no services", async () => {
      restore({ services: {} });
      await stepHeading("Basics");
      expect(screen.getByText("Draft restored")).toBeInTheDocument();
      expect(screen.getByLabelText("Name")).toHaveValue("half");

      fireEvent.click(startOver());

      expect(screen.queryByRole("alertdialog")).toBeNull();
      expect(screen.getByLabelText("Name")).toHaveValue("");
      await waitFor(() => expect(screen.getByLabelText("Name")).toHaveFocus());
      expect(screen.queryByRole("button", { name: "Start over" })).toBeNull();
      expect(screen.queryByText("Draft restored")).toBeNull();
      expect(localStorage.getItem("op-wizard-draft:mock-user-1")).toBeNull();
    });

    it("asks first when the draft has enabled services", async () => {
      restore({
        services: { vpc: { enabled: true }, s3: { enabled: true } },
      });
      await stepHeading("Basics");

      // A real click focuses the button (jsdom's does not).
      act(() => startOver().focus());
      fireEvent.click(startOver());
      let dialog = await screen.findByRole("alertdialog", {
        name: "Start over?",
      });
      expect(dialog).toHaveTextContent(
        "The draft is cleared, including its 2 enabled services.",
      );
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Keep draft" }),
      );
      await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
      expect(screen.getByLabelText("Name")).toHaveValue("half");
      // Kept: focus goes back to Start over, not to the page.
      await waitFor(() => expect(startOver()).toHaveFocus());

      fireEvent.click(startOver());
      dialog = await screen.findByRole("alertdialog");
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Start over" }),
      );
      await waitFor(() =>
        expect(screen.getByLabelText("Name")).toHaveValue(""),
      );
      await waitFor(() => expect(screen.getByLabelText("Name")).toHaveFocus());
      expect(localStorage.getItem("op-wizard-draft:mock-user-1")).toBeNull();
    });

    it("keeps Start over next to the save time once it changes", async () => {
      restore({ services: {} });
      await stepHeading("Basics");
      fireEvent.change(screen.getByLabelText("Name"), {
        target: { value: "halfway" },
      });
      expect(screen.getByText(/Draft saved/)).toBeInTheDocument();
      expect(startOver()).toBeInTheDocument();
    });

    it("is not offered on a new wizard", async () => {
      localStorage.clear();
      renderWizardCreate(vi.fn());
      await stepHeading("Basics");
      expect(screen.queryByRole("button", { name: "Start over" })).toBeNull();
    });
  });

  // An untouched wizard is not a draft: nothing is kept, nothing is said.
  it("keeps no draft of an untouched wizard", async () => {
    localStorage.clear();
    renderWizardCreate(vi.fn());
    await stepHeading("Basics");
    expect(screen.queryByText(/Draft saved/)).toBeNull();

    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "prod" },
    });
    expect(screen.getByText(/Draft saved/)).toBeInTheDocument();
    // Typed back to where it started: no draft again.
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "" } });
    expect(screen.queryByText(/Draft saved/)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(await screen.findByText("Environment list")).toBeInTheDocument();
    expect(screen.queryByText(/Draft saved/)).toBeNull();
    expect(localStorage.getItem("op-wizard-draft:mock-user-1")).toBeNull();
  });

  // Switching git off and on again adds an empty deploy key: no real edit.
  it("leaves edit mode without asking after a net-zero edit", async () => {
    renderWizardEdit(vi.fn());
    await stepHeading("Services");
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    await stepHeading("Basics");
    const git = screen.getByRole("switch", { name: /git repository/i });
    fireEvent.click(git);
    fireEvent.click(git);

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(await screen.findByText("Environment detail")).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("asks before discarding unsaved edits on Cancel", async () => {
    renderWizardEdit(vi.fn());
    await stepHeading("Services");
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    fireEvent.change(await screen.findByPlaceholderText("e.g. example.com"), {
      target: { value: "new.example.com" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    const dialog = await screen.findByRole("alertdialog", {
      name: "Discard changes?",
    });
    expect(
      within(dialog).getByText("Your edits to demo-prod will be lost."),
    ).toBeInTheDocument();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Keep editing" }),
    );
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(screen.getByPlaceholderText("e.g. example.com")).toHaveValue(
      "new.example.com",
    );

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Discard",
      }),
    );
    expect(await screen.findByText("Environment detail")).toBeInTheDocument();
  });

  // Every way out through the shell asks first: links (sidebar, breadcrumbs,
  // user menu) and the palette (guardedNavigate).
  describe("leaving unsaved edits through the shell", () => {
    const editDomain = async () => {
      renderWizardEdit(vi.fn());
      await stepHeading("Services");
      fireEvent.click(screen.getByRole("button", { name: "Back" }));
      fireEvent.change(await screen.findByPlaceholderText("e.g. example.com"), {
        target: { value: "new.example.com" },
      });
    };
    const asks = async () => {
      expect(
        await screen.findByRole("alertdialog", { name: "Discard changes?" }),
      ).toBeInTheDocument();
      expect(screen.queryByText("Environment list")).toBeNull();
      expect(screen.queryByText("Environment detail")).toBeNull();
      expect(screen.queryByText("Settings")).toBeNull();
    };

    it("asks on a sidebar link", async () => {
      await editDomain();
      fireEvent.click(
        within(
          screen.getByRole("navigation", { name: "Main navigation" }),
        ).getByRole("link", { name: "Environments" }),
      );
      await asks();
    });

    it("asks on a breadcrumb", async () => {
      await editDomain();
      fireEvent.click(
        within(
          screen.getByRole("navigation", { name: "Breadcrumb" }),
        ).getByRole("link", { name: "demo-prod" }),
      );
      await asks();
    });

    it("asks on a palette jump", async () => {
      await editDomain();
      fireEvent.keyDown(document, { key: "k", metaKey: true });
      fireEvent.click(
        within(await screen.findByRole("dialog")).getByRole("option", {
          name: "Environments",
        }),
      );
      await asks();
    });

    it("asks on the user menu's Settings", async () => {
      await editDomain();
      fireEvent.pointerDown(
        screen.getByRole("button", { name: /Account menu/ }),
        { button: 0, ctrlKey: false },
      );
      fireEvent.click(
        await screen.findByRole("menuitem", { name: "Settings" }),
      );
      await asks();
    });

    it("leaves after Discard", async () => {
      await editDomain();
      fireEvent.click(
        within(
          screen.getByRole("navigation", { name: "Main navigation" }),
        ).getByRole("link", { name: "Environments" }),
      );
      fireEvent.click(
        within(await screen.findByRole("alertdialog")).getByRole("button", {
          name: "Discard",
        }),
      );
      expect(await screen.findByText("Environment list")).toBeInTheDocument();
    });
  });

  // Create mode keeps its draft, so the sidebar leaves at once.
  it("leaves create mode through the sidebar without asking", async () => {
    localStorage.clear();
    renderWizard();
    fireEvent.change(await screen.findByPlaceholderText("e.g. production"), {
      target: { value: "prod" },
    });

    fireEvent.click(
      within(
        screen.getByRole("navigation", { name: "Main navigation" }),
      ).getByRole("link", { name: "Environments" }),
    );

    expect(await screen.findByText("Environment list")).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(localStorage.getItem("op-wizard-draft:mock-user-1")).not.toBeNull();
  });

  // Each wizard (create, or one environment's edit) starts afresh: the
  // router keeps the page when only the wizard it shows changes.
  describe("switching wizards", () => {
    const DRAFT_KEY = "op-wizard-draft:mock-user-1";
    const sidebarLink = (name) =>
      within(
        screen.getByRole("navigation", { name: "Main navigation" }),
      ).getByRole("link", { name });

    it("opens an empty create wizard from an edit and keeps no draft of it", async () => {
      localStorage.clear();
      renderWizardEdit(vi.fn());
      await stepHeading("Services");

      fireEvent.click(sidebarLink("New environment"));

      expect(await stepHeading("Basics")).toBeInTheDocument();
      expect(screen.getByLabelText("Name")).toHaveValue("");
      expect(screen.getByLabelText("Name")).toBeEnabled();
      expect(screen.queryByText(/Draft saved/)).toBeNull();
      expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
    });

    it("restores the user's own create draft from an edit", async () => {
      localStorage.clear();
      localStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({
          name: "half",
          globalPrefix: "half-",
          provider: "aws",
          region: "us-east-1",
        }),
      );
      renderWizardEdit(vi.fn());
      await stepHeading("Services");

      fireEvent.click(sidebarLink("New environment"));

      expect(await stepHeading("Basics")).toBeInTheDocument();
      expect(screen.getByLabelText("Name")).toHaveValue("half");
      expect(screen.getByText("Draft restored")).toBeInTheDocument();
      const stored = JSON.parse(localStorage.getItem(DRAFT_KEY));
      expect(stored.name).toBe("half");
      expect(stored).not.toHaveProperty("id");
    });

    it("asks first with unsaved edits, then opens an empty create wizard", async () => {
      localStorage.clear();
      renderWizardEdit(vi.fn());
      await stepHeading("Services");
      fireEvent.click(screen.getByRole("button", { name: "Back" }));
      fireEvent.change(await screen.findByPlaceholderText("e.g. example.com"), {
        target: { value: "new.example.com" },
      });

      fireEvent.click(sidebarLink("New environment"));
      fireEvent.click(
        within(
          await screen.findByRole("alertdialog", { name: "Discard changes?" }),
        ).getByRole("button", { name: "Discard" }),
      );

      await waitFor(() =>
        expect(screen.getByLabelText("Name")).toHaveValue(""),
      );
      expect(screen.getByPlaceholderText("e.g. example.com")).toHaveValue("");
      expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
    });

    it("loads another environment's edit afresh", async () => {
      let answer;
      server.use(
        http.get(
          "*/environments/env-002",
          () => new Promise((resolve) => (answer = resolve)),
        ),
      );
      renderAt("/environments/env-001/edit", {
        outside: <Link to="/environments/env-002/edit">Edit staging</Link>,
      });
      await stepHeading("Services");

      fireEvent.click(screen.getByRole("link", { name: "Edit staging" }));

      // While it loads, nothing of demo-prod is left on screen.
      await waitFor(() => expect(answer).toBeDefined());
      expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
      expect(document.title).not.toBe("Edit demo-prod - OpenPrime");
      answer(
        HttpResponse.json(environments.find((env) => env.id === "env-002")),
      );
      await stepHeading("Services");
      await waitFor(() =>
        expect(document.title).toBe("Edit demo-staging - OpenPrime"),
      );
      fireEvent.click(screen.getByRole("button", { name: "Back" }));
      expect(await screen.findByLabelText("Name")).toHaveValue("demo-staging");
    });
  });

  it("leaves edit mode without asking when nothing changed", async () => {
    renderWizardEdit(vi.fn());
    await stepHeading("Services");

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(await screen.findByText("Environment detail")).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("says check and save on the edit stepper", async () => {
    renderWizardEdit(vi.fn());
    await stepHeading("Services");
    const stepper = screen.getByRole("navigation", { name: "Steps" });
    expect(within(stepper).getByText("Check and save")).toBeInTheDocument();
    expect(within(stepper).queryByText("Check and create")).toBeNull();
  });

  it("titles the tab after the task and the saved name", async () => {
    renderWizardEdit(vi.fn());
    await stepHeading("Services");
    expect(document.title).toBe("Edit demo-prod - OpenPrime");
  });

  it("never titles an edit Edit with no name", async () => {
    server.use(
      http.get("*/environments/env-001", () =>
        HttpResponse.json({ ...environments[0], name: "" }),
      ),
    );
    renderWizardEdit(vi.fn());
    await stepHeading("Services");
    expect(document.title).toBe("Edit environment - OpenPrime");
  });

  it("remembers that the Aura column was closed", async () => {
    localStorage.clear();
    renderWizard();
    await stepHeading("Basics");
    expect(
      screen.getByRole("complementary", { name: "Aura" }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Aura", pressed: true }),
    );

    expect(screen.queryByRole("complementary", { name: "Aura" })).toBeNull();
    expect(localStorage.getItem("op-wizard-aura-open")).toBe("false");
  });

  // Spec 38: the column toggle and the sheet trigger show Aura's mark.
  it("marks both Aura toggles with the OpenPrime AI symbol", async () => {
    localStorage.clear();
    renderWizard();
    await stepHeading("Basics");
    const toggles = screen.getAllByRole("button", { name: "Aura" });
    expect(toggles).toHaveLength(2);
    for (const toggle of toggles) {
      const mark = toggle.querySelector('[data-slot="aura-mark"]');
      expect(mark).toHaveAttribute("src", aiSymbol);
      expect(mark).toHaveAttribute("aria-hidden");
      expect(toggle.querySelector("svg")).toBeNull();
    }
  });

  // Aura has nothing to offer before the edited environment is there.
  it("shows no Aura sheet trigger while the environment loads", async () => {
    server.use(http.get("*/environments/env-001", () => new Promise(() => {})));
    renderWizardEdit(vi.fn());
    expect(
      await screen.findByRole("button", { name: "Cancel" }),
    ).toBeInTheDocument();
    expect(
      screen
        .queryAllByRole("button", { name: "Aura" })
        .filter((b) => b.getAttribute("aria-haspopup") === "dialog"),
    ).toEqual([]);
  });

  it("keeps the Aura conversation when the sheet closes and opens again", async () => {
    localStorage.clear();
    // Column closed: the sheet is the only Aura.
    localStorage.setItem("op-wizard-aura-open", "false");
    server.use(
      http.post(
        "*/ai/chat",
        () =>
          new HttpResponse(
            'data: {"chunk":"Use eu-west-1."}\n\ndata: {"done":true}\n\n',
            { headers: { "Content-Type": "text/event-stream" } },
          ),
      ),
    );
    renderWizard();
    await stepHeading("Basics");
    // Below 2xl the top bar's Aura opens the sheet (the column toggle hides).
    const openSheet = () =>
      fireEvent.click(
        screen
          .getAllByRole("button", { name: "Aura" })
          .find((b) => b.getAttribute("aria-haspopup") === "dialog"),
      );

    openSheet();
    const sheet = await screen.findByRole("dialog", { name: "Aura" });
    const input = within(sheet).getByRole("textbox", { name: "Message Aura" });
    fireEvent.change(input, { target: { value: "Which region?" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(
      await within(sheet).findByText("Use eu-west-1."),
    ).toBeInTheDocument();
    fireEvent.change(input, { target: { value: "And for staging?" } });

    // The Escape that ends an IME composition leaves the sheet open.
    fireEvent.keyDown(input, { key: "Escape", isComposing: true });
    expect(screen.getByRole("dialog", { name: "Aura" })).toBeInTheDocument();
    fireEvent.keyDown(input, { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Aura" })).toBeNull(),
    );

    openSheet();
    const again = await screen.findByRole("dialog", { name: "Aura" });
    expect(within(again).getByText("Which region?")).toBeInTheDocument();
    expect(within(again).getByText("Use eu-west-1.")).toBeInTheDocument();
    expect(
      within(again).getByRole("textbox", { name: "Message Aura" }),
    ).toHaveValue("And for staging?");
  });

  it("keeps a question to Aura about a service when its dialog closes", async () => {
    renderWizardEdit(vi.fn());
    await stepHeading("Services");
    const askAboutVpc = () =>
      fireEvent.click(
        screen.getByRole("button", {
          name: "Ask Aura about Virtual Private Cloud (VPC)",
        }),
      );
    const dialogInput = async () =>
      within(
        await screen.findByRole("dialog", { name: /Ask Aura about/ }),
      ).getByRole("textbox", { name: "Message Aura" });

    askAboutVpc();
    const input = await dialogInput();
    fireEvent.change(input, { target: { value: "Do I need 3 AZs?" } });
    fireEvent.keyDown(input, { key: "Escape" });
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: /Ask Aura about/ }),
      ).toBeNull(),
    );

    askAboutVpc();
    expect(await dialogInput()).toHaveValue("Do I need 3 AZs?");
  });

  // Leaving drops the conversations; their answers must not run on (the
  // backend stops the model only when the connection closes).
  it("stops Aura's answers in flight when the wizard closes", async () => {
    localStorage.clear();
    const signals = [];
    server.use(
      http.post("*/ai/chat", ({ request }) => {
        signals.push(request.signal);
        return new Promise(() => {});
      }),
    );
    renderWizardEdit(vi.fn());
    await stepHeading("Services");
    const ask = (input) => {
      fireEvent.change(input, { target: { value: "Is this right?" } });
      fireEvent.keyDown(input, { key: "Enter" });
    };

    ask(
      within(screen.getByRole("complementary", { name: "Aura" })).getByRole(
        "textbox",
        { name: "Message Aura" },
      ),
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: "Ask Aura about Virtual Private Cloud (VPC)",
      }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: /Ask Aura about/,
    });
    ask(within(dialog).getByRole("textbox", { name: "Message Aura" }));
    await waitFor(() => expect(signals).toHaveLength(2));
    fireEvent.keyDown(
      within(dialog).getByRole("textbox", { name: "Message Aura" }),
      { key: "Escape" },
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(await screen.findByText("Environment detail")).toBeInTheDocument();
    await waitFor(() =>
      expect(signals.map((signal) => signal.aborted)).toEqual([true, true]),
    );
  });

  it("marks a step completed with a check once the user advances past it", async () => {
    localStorage.clear();
    renderWizardCreate(vi.fn());
    fireEvent.change(await screen.findByPlaceholderText("e.g. production"), {
      target: { value: "prod" },
    });
    expect(screen.queryByRole("img", { name: "Completed" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));

    await stepHeading("Services");
    expect(screen.getAllByRole("img", { name: "Completed" })).toHaveLength(1);
  });

  // Regression for OP-213: the API answers snake_case (global_prefix) while the
  // wizard's submit guard reads camelCase (globalPrefix), so before the load
  // boundary normalized the shape every Save Changes failed with "Please enter
  // an environment name and global prefix".
  it("saves an environment loaded from the snake_case API shape", async () => {
    const onUpdateEnvironment = vi.fn().mockResolvedValue({ id: "env-001" });
    renderWizardEdit(onUpdateEnvironment);

    // Edit mode opens on step 2 (services); Save changes lives on the last step.
    await stepHeading("Services");
    let save = screen.queryByRole("button", { name: /Save Changes/i });
    while (!save) {
      fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
      await waitFor(() =>
        expect(
          screen.queryByRole("button", { name: /Continue/i }) ||
            screen.queryByRole("button", { name: /Save Changes/i }),
        ).toBeInTheDocument(),
      );
      save = screen.queryByRole("button", { name: /Save Changes/i });
    }

    fireEvent.click(save);

    await waitFor(() => expect(onUpdateEnvironment).toHaveBeenCalledTimes(1));
    const submitted = onUpdateEnvironment.mock.calls[0][0];
    expect(submitted).toMatchObject({
      id: "env-001",
      name: "demo-prod",
      globalPrefix: "op-",
    });
    // Orphaned chart keys never reach the save payload.
    expect(Object.keys(submitted.services.eks.helmCharts)).not.toContain(
      "thanos",
    );
  });

  // Inverted for OP-244. Step 1 used to be sealed off in edit mode because it
  // was wholly read-only. It no longer is: it carries the domain field, which is
  // editable on purpose so a customer who delegates a domain later does not have
  // to recreate the environment. Sealing the step would put that field out of
  // reach — the lock now lives on the two fields that actually need it.
  it("lets edit mode reach the basic-configuration step, where only name and prefix are locked", async () => {
    renderWizardEdit(vi.fn());

    await stepHeading("Services");

    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    await stepHeading("Basics");

    expect(screen.getByPlaceholderText("e.g. production")).toBeDisabled();
    expect(screen.getByPlaceholderText("e.g. example.com")).not.toBeDisabled();
  });

  // env-001 keeps its state in op-demo-tf-state: show it; Change offers
  // another bucket, a new one included, as main did.
  it("shows the existing state bucket in edit mode, with Change for another", async () => {
    renderWizardEdit(vi.fn());
    await stepHeading("Services");
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    await stepHeading("Basics");

    const section = screen.getByRole("region", {
      name: "Terraform state backend",
    });
    expect(within(section).getByText("op-demo-tf-state")).toBeInTheDocument();
    expect(
      within(section).getByRole("button", { name: "Copy bucket name" }),
    ).toBeInTheDocument();
    expect(
      within(section).queryByRole("button", { name: "Create backend" }),
    ).toBeNull();
    expect(within(section).queryByRole("radio")).toBeNull();

    fireEvent.click(
      within(section).getByRole("button", { name: "Change state bucket" }),
    );
    expect(
      within(section).getByRole("radio", { name: /Use an existing bucket/ }),
    ).toBeChecked();
    expect(
      within(section).getByRole("radio", { name: /Create a new bucket/ }),
    ).toBeInTheDocument();
    expect(within(section).getByLabelText("Bucket name")).toHaveValue(
      "op-demo-tf-state",
    );
    expect(within(section).getByLabelText("Bucket name")).toHaveFocus();
  });

  // As on main, Save does not hold a switched-on git section without a URL:
  // Review warns and the environment saves as it is.
  it("saves a switched-on git repository without a URL and warns on Review", async () => {
    server.use(
      http.get("*/environments/env-001", () =>
        HttpResponse.json({
          ...environments[0],
          git_repository: { enabled: true, url: "", branch: "main" },
        }),
      ),
    );
    const onUpdateEnvironment = vi.fn().mockResolvedValue({ id: "env-001" });
    renderWizardEdit(onUpdateEnvironment);
    await stepHeading("Services");
    while (screen.queryByRole("button", { name: /Continue/i })) {
      fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    }
    await stepHeading("Review");
    expect(
      screen.getByText("Delivery is incomplete.").parentElement,
    ).toHaveTextContent("until you add the repository URL.");

    fireEvent.click(screen.getByRole("button", { name: /Save changes/i }));

    await waitFor(() => expect(onUpdateEnvironment).toHaveBeenCalledTimes(1));
    expect(onUpdateEnvironment.mock.calls[0][0].gitRepository).toMatchObject({
      enabled: true,
      url: "",
    });
  });

  it("lists a missing service prerequisite on Review and links to Services", async () => {
    localStorage.clear();
    const onCreateEnvironment = vi.fn();
    renderWizardCreate(onCreateEnvironment);
    fireEvent.change(await screen.findByPlaceholderText("e.g. production"), {
      target: { value: "prod" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    await stepHeading("Services");
    // EKS on, VPC left off.
    fireEvent.click(
      screen.getByRole("switch", { name: /Enable Elastic Kubernetes/ }),
    );
    while (screen.queryByRole("button", { name: /Continue/i })) {
      fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    }
    await stepHeading("Review");

    expect(
      screen.getByText("EKS requires VPC to be enabled"),
    ).toBeInTheDocument();
    // Field-level checks of disabled services are not listed.
    expect(screen.queryByText(/Allow Explicit Index/)).toBeNull();
    // Shown, not gating: Create stays enabled.
    expect(
      screen.getByRole("button", { name: /Create environment/i }),
    ).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "Go to Services" }));
    await stepHeading("Services");
    expect(onCreateEnvironment).not.toHaveBeenCalled();
  });

  it("lists every problem of an enabled service on Review, and only real ones", async () => {
    localStorage.clear();
    renderWizardCreate(vi.fn());
    fireEvent.change(await screen.findByPlaceholderText("e.g. production"), {
      target: { value: "prod" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    await stepHeading("Services");
    // Switching it on opens its settings.
    fireEvent.click(
      screen.getByRole("switch", {
        name: "Enable Virtual Private Cloud (VPC)",
      }),
    );
    fireEvent.change(screen.getByLabelText("CIDR Block"), {
      target: { value: "10.0.0" },
    });
    // A numeric option, handed over by the select as text.
    fireEvent.change(screen.getByLabelText("Availability Zones"), {
      target: { value: "3" },
    });
    while (screen.queryByRole("button", { name: /Continue/i })) {
      fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    }
    await stepHeading("Review");

    const callout = screen.getByText("Services need attention.").parentElement;
    expect(callout).toHaveTextContent(
      "Virtual Private Cloud (VPC): CIDR Block format is invalid",
    );
    expect(callout).not.toHaveTextContent(/Availability Zones/);
    expect(within(callout).getAllByRole("listitem")).toHaveLength(1);
  });

  // From Review's list to the field: the rows with a problem are marked and
  // the first one opens.
  it("marks and opens the service with a problem from Review", async () => {
    server.use(
      http.get("*/environments/env-001", () =>
        HttpResponse.json({
          ...environments[0],
          services: {
            ...environments[0].services,
            vpc: { ...environments[0].services.vpc, cidr: "10.0.0" },
          },
        }),
      ),
    );
    renderWizardEdit(vi.fn());
    await stepHeading("Services");
    // Opened on it; closed here, so Review's link has to open it again.
    fireEvent.click(
      screen.getByRole("button", { name: "Virtual Private Cloud (VPC)" }),
    );
    expect(screen.queryByLabelText("CIDR Block")).toBeNull();
    while (screen.queryByRole("button", { name: /Continue/i })) {
      fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    }
    await stepHeading("Review");

    fireEvent.click(screen.getByRole("button", { name: "Go to Services" }));
    await stepHeading("Services");
    const row = (name) =>
      screen.getByRole("switch", { name: `Enable ${name}` }).closest("li");
    expect(
      within(row("Virtual Private Cloud (VPC)")).getByText("Needs attention"),
    ).toBeInTheDocument();
    expect(
      within(row("Elastic Kubernetes Service (EKS)")).queryByText(
        "Needs attention",
      ),
    ).toBeNull();
    expect(screen.getByLabelText("CIDR Block")).toHaveValue("10.0.0");
  });

  it("lets Review's Edit open Basics in edit mode", async () => {
    renderWizardEdit(vi.fn());
    await stepHeading("Services");
    while (screen.queryByRole("button", { name: /Continue/i })) {
      fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    }
    await stepHeading("Review");

    fireEvent.click(screen.getByRole("button", { name: "Edit basics" }));
    await stepHeading("Basics");
  });

  // Continue turns into Create under the pointer: the second click of a
  // double click must not create the environment.
  it("never creates on the second click of a double click on Continue", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      localStorage.clear();
      const onCreateEnvironment = vi.fn().mockResolvedValue({ id: "env-new" });
      renderWizardCreate(onCreateEnvironment);
      fireEvent.change(await screen.findByPlaceholderText("e.g. production"), {
        target: { value: "prod" },
      });
      fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
      await stepHeading("Services");

      const primary = screen.getByRole("button", { name: /Continue/i });
      fireEvent.click(primary, { detail: 1 });
      await stepHeading("Review");
      fireEvent.click(
        screen.getByRole("button", { name: /Create environment/i }),
        { detail: 2 },
      );
      await act(() => vi.advanceTimersByTimeAsync(20));
      expect(onCreateEnvironment).not.toHaveBeenCalled();

      // Once Create has shown for a moment, a click creates it, even a quick
      // deliberate second click (detail 2).
      await act(() => vi.advanceTimersByTimeAsync(400));
      fireEvent.click(
        screen.getByRole("button", { name: /Create environment/i }),
        { detail: 2 },
      );
      await waitFor(() => expect(onCreateEnvironment).toHaveBeenCalledTimes(1));
    } finally {
      vi.useRealTimers();
    }
  });

  // The control that had focus often goes away (stepper row, Back, Review's
  // Edit, presets, Clear all): focus lands on the step's h1, never on <body>.
  describe("focus", () => {
    const toServices = async () => {
      localStorage.clear();
      renderWizardCreate(vi.fn());
      fireEvent.change(await screen.findByPlaceholderText("e.g. production"), {
        target: { value: "prod" },
      });
      fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
      return stepHeading("Services");
    };
    // Focuses the control first, as a keyboard user would, then clicks it.
    const press = (button) => {
      button.focus();
      fireEvent.click(button);
    };

    it("moves to the new step's heading on Continue and on Back", async () => {
      const services = await toServices();
      await waitFor(() => expect(services).toHaveFocus());

      press(screen.getByRole("button", { name: "Back" }));
      const basics = await stepHeading("Basics");
      await waitFor(() => expect(basics).toHaveFocus());
      // Back is gone on step 1, focus did not fall to the page.
      expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
    });

    it("moves to the heading of the step a stepper row or Review's Edit opens", async () => {
      await toServices();
      while (screen.queryByRole("button", { name: /Continue/i })) {
        fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
      }
      await stepHeading("Review");

      press(screen.getByRole("button", { name: "Edit services" }));
      const services = await stepHeading("Services");
      await waitFor(() => expect(services).toHaveFocus());

      const stepper = screen.getByRole("navigation", { name: "Steps" });
      press(within(stepper).getByRole("button", { name: /Basics/ }));
      const basics = await stepHeading("Basics");
      await waitFor(() => expect(basics).toHaveFocus());
    });

    it("moves to the heading when a preset or Clear all removes itself", async () => {
      const services = await toServices();
      press(screen.getByRole("button", { name: "VPC and EKS" }));
      expect(screen.queryByRole("button", { name: "VPC and EKS" })).toBeNull();
      await waitFor(() => expect(services).toHaveFocus());

      fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
      const helm = await stepHeading("Helm charts");
      press(screen.getByRole("button", { name: "Monitoring stack" }));
      await waitFor(() =>
        expect(screen.getByText("3 selected")).toBeInTheDocument(),
      );
      await waitFor(() => expect(helm).toHaveFocus());

      press(screen.getByRole("button", { name: "Clear all" }));
      await waitFor(() =>
        expect(screen.getByText("0 selected")).toBeInTheDocument(),
      );
      await waitFor(() => expect(helm).toHaveFocus());
    });

    it("moves to the outcome when Create backend replaces itself", async () => {
      localStorage.clear();
      renderWizardCreate(vi.fn());
      fireEvent.change(await screen.findByPlaceholderText("e.g. production"), {
        target: { value: "prod" },
      });
      fireEvent.change(await screen.findByLabelText("Credentials (optional)"), {
        target: { value: "cred-001" },
      });
      fireEvent.click(screen.getByRole("switch", { name: /state backend/i }));

      press(screen.getByRole("button", { name: "Create backend" }));

      const outcome = await screen.findByText("Backend created.");
      await waitFor(() =>
        expect(outcome.closest('[tabindex="-1"]')).toHaveFocus(),
      );
      expect(document.activeElement).toHaveTextContent(
        "Backend created. Bucket 123456789012-terraform-prod",
      );
    });

    // A problem no field shows (a draft without a provider): nothing to
    // point at, so focus stays where it was instead of jumping to the h1.
    it("keeps focus on Continue when no field shows the Basics problem", async () => {
      localStorage.clear();
      localStorage.setItem(
        "op-wizard-draft:mock-user-1",
        JSON.stringify({
          name: "half",
          globalPrefix: "half-",
          provider: "",
          region: "us-east-1",
          services: {},
        }),
      );
      renderWizardCreate(vi.fn());
      const basics = await stepHeading("Basics");

      const next = screen.getByRole("button", { name: /Continue/i });
      press(next);
      // Focus is to stay put: a short wait gives a wrong move its chance.
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(basics).toBeInTheDocument();
      expect(next).toHaveFocus();
    });

    it("moves no focus when edit mode opens on Services", async () => {
      renderWizardEdit(vi.fn());
      const services = await stepHeading("Services");
      // As above: nothing is to take the focus.
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(services).not.toHaveFocus();
      expect(document.body).toHaveFocus();
    });

    // Create with a Basics problem: the field wins over the heading.
    it("still goes to the first invalid field when Create sends the user back", async () => {
      await toServices();
      fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
      await stepHeading("Review");
      const stepper = screen.getByRole("navigation", { name: "Steps" });
      fireEvent.click(within(stepper).getByRole("button", { name: /Basics/ }));
      await stepHeading("Basics");
      fireEvent.change(screen.getByLabelText("Name"), {
        target: { value: "" },
      });
      fireEvent.click(
        within(stepper).getByRole("button", { name: /Services/ }),
      );
      await stepHeading("Services");
      while (screen.queryByRole("button", { name: /Continue/i })) {
        fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
      }
      press(await screen.findByRole("button", { name: /Create environment/i }));

      await stepHeading("Basics");
      await waitFor(() => expect(screen.getByLabelText("Name")).toHaveFocus());
    });
  });

  // Custom values are not kept (D-8): the step says so and offers them on
  // enabled charts.
  it("offers custom values on the Helm step and says charts keep their defaults", async () => {
    localStorage.clear();
    renderWizardCreate(vi.fn());
    fireEvent.change(await screen.findByPlaceholderText("e.g. production"), {
      target: { value: "prod" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    await stepHeading("Services");
    fireEvent.click(screen.getByRole("button", { name: "VPC and EKS" }));
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    await stepHeading("Helm charts");

    expect(
      screen.getByText(
        "Charts are generated with their default values. Custom values are not kept yet: edit a chart's values file in the generated repository.",
      ),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Monitoring stack" }));
    expect(
      screen.getByRole("switch", { name: "Install Prometheus Stack" }),
    ).toHaveAttribute("aria-checked", "true");
    expect(
      screen.getByRole("button", {
        name: "Add custom values for Prometheus Stack",
      }),
    ).toBeInTheDocument();
  });

  describe("Helm custom values", () => {
    const VALUES = "grafana:\n  replicas: 2";
    const stored = environments.find((e) => e.id === "env-001").services.eks
      .helmCharts;
    const valuesDialog = () => screen.getByRole("dialog");
    const editor = () =>
      within(valuesDialog()).getByRole("textbox", { name: "Values" });
    const saveValues = async (text) => {
      fireEvent.change(editor(), { target: { value: text } });
      fireEvent.click(
        within(valuesDialog()).getByRole("button", { name: "Save values" }),
      );
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    };
    const closeValues = async () => {
      fireEvent.click(
        within(valuesDialog()).getByRole("button", { name: "Cancel" }),
      );
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    };
    // env-001 as an earlier client stored it: Cert-Manager with a text.
    const serveStoredValues = (values) => {
      const env = environments.find((e) => e.id === "env-001");
      server.use(
        http.get("*/environments/env-001", () =>
          HttpResponse.json({
            ...env,
            services: {
              ...env.services,
              eks: {
                ...env.services.eks,
                helmCharts: {
                  ...stored,
                  certManager: {
                    ...stored.certManager,
                    customValues: true,
                    values,
                  },
                },
              },
            },
          }),
        ),
      );
    };
    // Continue until the last step's submit button shows.
    const continueTo = async (name) => {
      let submit = screen.queryByRole("button", { name });
      while (!submit) {
        fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
        await waitFor(() =>
          expect(
            screen.queryByRole("button", { name: /Continue/i }) ||
              screen.queryByRole("button", { name }),
          ).toBeInTheDocument(),
        );
        submit = screen.queryByRole("button", { name });
      }
      return submit;
    };

    // As on main (D-7, D-8): Save marks the chart; its text is never sent
    // or drafted, and Review promises nothing.
    it("marks the chart and never sends or drafts the values text", async () => {
      localStorage.clear();
      const onCreateEnvironment = vi.fn().mockResolvedValue({ id: "env-new" });
      renderWizardCreate(onCreateEnvironment);
      fireEvent.change(await screen.findByPlaceholderText("e.g. production"), {
        target: { value: "prod" },
      });
      fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
      await stepHeading("Services");
      fireEvent.click(screen.getByRole("button", { name: "VPC and EKS" }));
      fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
      await stepHeading("Helm charts");
      fireEvent.click(screen.getByRole("button", { name: "Monitoring stack" }));
      fireEvent.click(
        screen.getByRole("button", {
          name: "Add custom values for Prometheus Stack",
        }),
      );
      await saveValues(VALUES);

      const draft = JSON.parse(
        localStorage.getItem("op-wizard-draft:mock-user-1"),
      );
      expect(draft.services.eks.helmCharts.prometheusStack).toEqual({
        enabled: true,
        customValues: true,
      });

      const create = await continueTo(/Create Environment/i);
      expect(screen.queryByText("Custom values")).toBeNull();
      fireEvent.click(create);
      await waitFor(() => expect(onCreateEnvironment).toHaveBeenCalledTimes(1));
      const charts =
        onCreateEnvironment.mock.calls[0][0].services.eks.helmCharts;
      expect(charts.prometheusStack).toEqual({
        enabled: true,
        customValues: true,
      });
      expect(charts.loki).toEqual({ enabled: true, customValues: false });
    });

    // As on main, the services go as the draft holds them.
    it("creates with the values text a draft holds, as main", async () => {
      localStorage.clear();
      const env = createEmptyEnvironment("aws");
      env.name = "half";
      env.globalPrefix = "half-";
      env.services.vpc.enabled = true;
      env.services.eks.enabled = true;
      env.services.eks.helmCharts.prometheusStack = {
        enabled: true,
        customValues: true,
        values: VALUES,
      };
      localStorage.setItem("op-wizard-draft:mock-user-1", JSON.stringify(env));
      const onCreateEnvironment = vi.fn().mockResolvedValue({ id: "env-new" });
      renderWizardCreate(onCreateEnvironment);
      await stepHeading("Basics");

      fireEvent.click(await continueTo(/Create Environment/i));
      await waitFor(() => expect(onCreateEnvironment).toHaveBeenCalledTimes(1));
      expect(
        onCreateEnvironment.mock.calls[0][0].services.eks.helmCharts
          .prometheusStack,
      ).toEqual({ enabled: true, customValues: true, values: VALUES });
    });

    it("marks a chart in edit mode and keeps a stored values text, as main", async () => {
      serveStoredValues(VALUES);
      const onUpdateEnvironment = vi.fn().mockResolvedValue({ id: "env-001" });
      renderWizardEdit(onUpdateEnvironment);
      await stepHeading("Services");
      fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
      await stepHeading("Helm charts");

      // The editor starts empty: no text is kept to open.
      fireEvent.click(
        screen.getByRole("button", {
          name: "Add custom values for Cert-Manager",
        }),
      );
      expect(editor()).toHaveValue("");
      await closeValues();

      fireEvent.click(
        screen.getByRole("button", {
          name: "Add custom values for Prometheus Stack",
        }),
      );
      await saveValues(VALUES);

      // A saved change is an edit like any other.
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      const guard = await screen.findByRole("alertdialog", {
        name: "Discard changes?",
      });
      fireEvent.click(
        within(guard).getByRole("button", { name: "Keep editing" }),
      );
      await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());

      fireEvent.click(await continueTo(/Save Changes/i));
      await waitFor(() => expect(onUpdateEnvironment).toHaveBeenCalledTimes(1));
      const charts =
        onUpdateEnvironment.mock.calls[0][0].services.eks.helmCharts;
      expect(charts.prometheusStack).toEqual({
        ...stored.prometheusStack,
        customValues: true,
      });
      expect(charts.certManager).toEqual({
        ...stored.certManager,
        customValues: true,
        values: VALUES,
      });
    });

    // Aura needs which charts are on, not a stored YAML text: neither the
    // service dialog nor the sheet sends it.
    it("never sends a stored values text to Aura", async () => {
      const bodies = [];
      server.use(
        http.post("*/ai/chat", async ({ request }) => {
          bodies.push(await request.text());
          return new HttpResponse(
            'data: {"chunk":"ok"}\n\ndata: {"done":true}\n\n',
            { headers: { "Content-Type": "text/event-stream" } },
          );
        }),
      );
      serveStoredValues("grafana:\n  adminPassword: hunter2");
      localStorage.setItem("op-wizard-aura-open", "false");
      renderWizardEdit(vi.fn());
      await stepHeading("Services");
      const ask = (input) => {
        fireEvent.change(input, { target: { value: "Is this right?" } });
        fireEvent.keyDown(input, { key: "Enter" });
      };

      fireEvent.click(
        screen.getByRole("button", {
          name: "Ask Aura about Elastic Kubernetes Service (EKS)",
        }),
      );
      const dialog = await screen.findByRole("dialog", {
        name: /Ask Aura about/,
      });
      ask(within(dialog).getByRole("textbox", { name: "Message Aura" }));
      await waitFor(() => expect(bodies).toHaveLength(1));
      fireEvent.keyDown(
        within(dialog).getByRole("textbox", { name: "Message Aura" }),
        { key: "Escape" },
      );
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

      fireEvent.click(
        screen
          .getAllByRole("button", { name: "Aura" })
          .find((b) => b.getAttribute("aria-haspopup") === "dialog"),
      );
      const sheet = await screen.findByRole("dialog", { name: "Aura" });
      ask(within(sheet).getByRole("textbox", { name: "Message Aura" }));
      await waitFor(() => expect(bodies).toHaveLength(2));

      expect(bodies[0]).toContain("certManager");
      for (const body of bodies) {
        expect(body).not.toContain("hunter2");
        expect(body).not.toMatch(/\\?"values\\?"/);
      }
    });

    it("sends the stored charts unchanged when nothing changed", async () => {
      const onUpdateEnvironment = vi.fn().mockResolvedValue({ id: "env-001" });
      renderWizardEdit(onUpdateEnvironment);
      await stepHeading("Services");

      fireEvent.click(await continueTo(/Save Changes/i));
      await waitFor(() => expect(onUpdateEnvironment).toHaveBeenCalledTimes(1));
      // Pruned on load: a chart the catalog no longer has.
      const { thanos: _thanos, ...kept } = stored;
      expect(
        JSON.stringify(
          onUpdateEnvironment.mock.calls[0][0].services.eks.helmCharts,
        ),
      ).toBe(JSON.stringify(kept));
    });
  });

  // Rotating the deploy key: the environment has one, so the key opens on
  // "Generate in browser", which says so and offers a replacement. On "Paste
  // existing key" the field is empty, which read as if the key had been lost
  // (reported 2026-11-24).
  it("offers a replacement deploy key when editing an environment that has one", async () => {
    generateSshKeyPair.mockResolvedValue({
      privateKey: "rotated-private-key",
      publicKey: "ssh-ed25519 rotated-public-key",
    });
    renderWizardEdit(vi.fn());

    // Edit mode opens on step 2; Back goes to Basics.
    await stepHeading("Services");
    fireEvent.click(screen.getByRole("button", { name: "Back" }));

    expect(
      await screen.findByRole("tab", { name: "Generate in browser" }),
    ).toHaveAttribute("aria-selected", "true");
    // The paste panel says it too, but it is hidden; this is the open one.
    expect(
      within(screen.getByRole("tabpanel")).getByText(
        /A key is already configured \(SHA256:mockDemoInfraDeployKey\)/,
      ),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Generate replacement key" }),
    );

    expect(
      await screen.findByText(
        /This key replaces the current one \(SHA256:mockDemoInfraDeployKey\)/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: /Open deploy keys for openprime\/demo-infra/,
      }),
    ).toHaveAttribute(
      "href",
      "https://github.com/openprime/demo-infra/settings/keys/new",
    );
  });

  // A new environment starts with the default (or only) saved key; one being
  // edited keeps its own choice, here none, although a key is saved.
  it("does not choose a saved key for an environment being edited", async () => {
    // An environment saved without a key (the fixture's demo-prod has one).
    server.use(
      http.get("*/environments/env-001", () =>
        HttpResponse.json({
          ...environments[0],
          cloud_credential_id: null,
          cloudCredential: null,
        }),
      ),
    );
    renderWizardEdit(vi.fn());

    // Edit mode opens on step 2; Back goes to Basics.
    await stepHeading("Services");
    fireEvent.click(screen.getByRole("button", { name: "Back" }));

    expect(
      await screen.findByRole("option", {
        name: "aws-sandbox - 123456789012 (default)",
      }),
    ).toBeInTheDocument();
    expect(screen.getByDisplayValue("No credentials")).toBeInTheDocument();
  });

  // The create payload is an explicit whitelist, so a new field renders,
  // validates and reviews correctly while being dropped on the way out.
  it("sends the domain in the create payload", async () => {
    const onCreateEnvironment = vi.fn().mockResolvedValue({ id: "env-new" });
    renderWizardCreate(onCreateEnvironment);

    await stepHeading("Basics");
    fireEvent.change(screen.getByPlaceholderText("e.g. production"), {
      target: { value: "prod" },
    });
    fireEvent.change(screen.getByPlaceholderText("e.g. example.com"), {
      target: { value: "example.com" },
    });

    let create = screen.queryByRole("button", { name: /Create Environment/i });
    while (!create) {
      fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
      await waitFor(() =>
        expect(
          screen.queryByRole("button", { name: /Continue/i }) ||
            screen.queryByRole("button", { name: /Create Environment/i }),
        ).toBeInTheDocument(),
      );
      create = screen.queryByRole("button", { name: /Create Environment/i });
    }

    fireEvent.click(create);
    await waitFor(() => expect(onCreateEnvironment).toHaveBeenCalledTimes(1));
    expect(onCreateEnvironment.mock.calls[0][0].domain).toBe("example.com");
  });
});
