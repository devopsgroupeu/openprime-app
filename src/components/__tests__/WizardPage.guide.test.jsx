import {
  render,
  screen,
  waitFor,
  fireEvent,
  within,
} from "@testing-library/react";
import { MemoryRouter, Routes, Route, useLocation } from "react-router";
import { vi } from "vitest";
import { ThemeProvider } from "../../contexts/ThemeContext";
import { ToastProvider } from "../../contexts/ToastContext";
import { AuthProvider } from "../../contexts/AuthContext";
import { OnboardingProvider } from "../../contexts/OnboardingContext";
import { SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import WizardPage from "../WizardPage";
import AppLayout from "../layout/AppLayout";
import GuideHost from "../onboarding/GuideHost";
import GuideSidebarCard from "../onboarding/GuideSidebarCard";
import { generateSshKeyPair } from "../../utils/sshKeyPair";
import { http, HttpResponse } from "msw";
import { server } from "../../mocks/server";

vi.mock("../../utils/sshKeyPair", () => ({ generateSshKeyPair: vi.fn() }));

// The wizard opened while the setup guide (OP-283) is running: the MSW
// fixtures give the account a saved AWS key and no environments, so the guide
// is before "Describe your environment" is done. The app shell gives every
// page a TooltipProvider, puts the guide's card in its sidebar and mounts
// GuideHost once; here the test does.

function LocationProbe() {
  return <p data-testid="location">{useLocation().pathname}</p>;
}

function renderWizard({ onCreateEnvironment, guided, withDock = false }) {
  const wizard = (
    <Routes>
      <Route
        path="/environments/create"
        element={
          <WizardPage
            onCreateEnvironment={onCreateEnvironment}
            onUpdateEnvironment={vi.fn()}
          />
        }
      />
      <Route path="*" element={<LocationProbe />} />
    </Routes>
  );
  return render(
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <TooltipProvider>
            <MemoryRouter initialEntries={["/environments/create"]}>
              {guided ? (
                <OnboardingProvider environments={[]}>
                  {wizard}
                  {withDock && (
                    <SidebarProvider>
                      <GuideSidebarCard />
                      <GuideHost />
                    </SidebarProvider>
                  )}
                </OnboardingProvider>
              ) : (
                wizard
              )}
            </MemoryRouter>
          </TooltipProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>,
  );
}

// The wizard as a page of the shell (Start over is in its top bar), with
// the guide's card in the sidebar and GuideHost mounted by AppLayout.
function renderInShell() {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <TooltipProvider>
            <MemoryRouter initialEntries={["/environments/create"]}>
              <OnboardingProvider environments={[]}>
                <Routes>
                  <Route element={<AppLayout environments={[]} />}>
                    <Route
                      path="/environments/create"
                      element={
                        <WizardPage
                          onCreateEnvironment={vi.fn()}
                          onUpdateEnvironment={vi.fn()}
                        />
                      }
                    />
                  </Route>
                </Routes>
              </OnboardingProvider>
            </MemoryRouter>
          </TooltipProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>,
  );
}

// The saved AWS key (src/mocks/fixtures.js credentials), the default.
const SAVED_KEY = "aws-sandbox - 123456789012 (default)";

// The guide's card in the sidebar, and its row of the current step, whose
// second line is the point the guide asks for (as in SetupGuide.test).
const findCard = () => screen.findByRole("region", { name: "Get started" });
const currentPoint = (card) => card.querySelector('[aria-current="step"]');

async function createEnvironment({ guided = false } = {}) {
  fireEvent.change(await screen.findByPlaceholderText("e.g. production"), {
    target: { value: "guided" },
  });
  // In the guide the state storage and repository sections are on: do what
  // it points at, so delivery is complete.
  if (guided) {
    await screen.findByDisplayValue(SAVED_KEY);
    fireEvent.click(screen.getByRole("button", { name: /Create backend/ }));
    await screen.findByText("Backend created.");
    fireEvent.change(
      screen.getByPlaceholderText("git@github.com:org/repo.git"),
      {
        target: { value: "git@github.com:acme/infra.git" },
      },
    );
  }
  for (let step = 0; step < 3; step += 1) {
    const next = screen.queryByRole("button", { name: /Continue/i });
    if (!next) break;
    fireEvent.click(next);
  }
  fireEvent.click(screen.getByRole("button", { name: /Create Environment/i }));
}

describe("WizardPage in the setup guide", () => {
  beforeEach(() => {
    localStorage.clear();
    generateSshKeyPair.mockResolvedValue({
      privateKey: "guided-private-key",
      publicKey: "ssh-ed25519 guided-public-key",
    });
  });

  it("switches the repository section on and generates the deploy key", async () => {
    renderWizard({ onCreateEnvironment: vi.fn(), guided: true });

    expect(
      await screen.findByPlaceholderText("git@github.com:org/repo.git"),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("tab", { name: "Generate in browser" }),
    ).toHaveAttribute("aria-selected", "true");
    expect(
      await screen.findByText("This generated key is selected for saving."),
    ).toBeInTheDocument();
    // The pipeline needs remote state: the section is on, one click away.
    expect(
      screen.getByRole("button", { name: /Create backend/ }),
    ).toBeInTheDocument();
    // The guide sits where the wizard's own progress box was.
    expect(screen.queryByText("Overall Progress")).not.toBeInTheDocument();
  });

  it("fills in the repository address pasted into the guide in step 2", async () => {
    server.use(
      http.get("*/users/me/preferences", () =>
        HttpResponse.json({
          preferences: {
            onboarding: { repoUrl: "git@github.com:acme/infra.git" },
          },
        }),
      ),
    );
    renderWizard({ onCreateEnvironment: vi.fn(), guided: true });

    expect(
      await screen.findByDisplayValue("git@github.com:acme/infra.git"),
    ).toBeInTheDocument();
    // Next to the generated key: where on GitHub it goes.
    expect(
      await screen.findByRole("link", {
        name: /Open deploy keys for acme\/infra/,
      }),
    ).toHaveAttribute(
      "href",
      "https://github.com/acme/infra/settings/keys/new",
    );
    expect(screen.getByText("Allow write access")).toBeVisible();
  });

  it("chooses the AWS key connected in step 1", async () => {
    renderWizard({ onCreateEnvironment: vi.fn(), guided: true });

    expect(await screen.findByDisplayValue(SAVED_KEY)).toBeInTheDocument();
  });

  // Reported 2026-11-24: AWS connected from the guide while the form was open,
  // and the form kept saying "No saved credentials found".
  it("reads the keys again when AWS is connected from the guide while the form is open", async () => {
    const saved = [];
    server.use(
      http.get("*/cloud-credentials", () =>
        HttpResponse.json({ credentials: saved }),
      ),
      http.post("*/cloud-credentials", async ({ request }) => {
        const body = await request.json();
        const cred = {
          id: "cred-9",
          name: body.name,
          provider: "aws",
          identifier: "AKIA****9999",
          isDefault: body.isDefault,
        };
        saved.push(cred);
        return HttpResponse.json(cred, { status: 201 });
      }),
    );
    renderWizard({
      onCreateEnvironment: vi.fn(),
      guided: true,
      withDock: true,
    });

    expect(
      await screen.findByText("No saved credentials."),
    ).toBeInTheDocument();
    // The step's row in the card is its Connect AWS.
    fireEvent.click(
      within(await findCard()).getByRole("button", {
        name: /Connect your AWS account/,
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

    expect(
      await screen.findByDisplayValue(
        "AWS 123456789012 - AKIA****9999 (default)",
      ),
    ).toBeInTheDocument();
  });

  // "Copy the key" ticks on a copy that worked, as on main; the redesign's
  // copy button reports it through onCopied.
  it("moves the guide on to GitHub once the public key is copied", async () => {
    server.use(
      http.get("*/users/me/preferences", () =>
        HttpResponse.json({
          preferences: {
            onboarding: { repoUrl: "git@github.com:acme/infra.git" },
          },
        }),
      ),
    );
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
    });
    renderWizard({
      onCreateEnvironment: vi.fn(),
      guided: true,
      withDock: true,
    });
    fireEvent.change(await screen.findByPlaceholderText("e.g. production"), {
      target: { value: "guided" },
    });
    await screen.findByDisplayValue(SAVED_KEY);
    fireEvent.click(screen.getByRole("button", { name: /Create backend/ }));
    await screen.findByText("Backend created.");

    const card = await findCard();
    await waitFor(() =>
      expect(currentPoint(card)).toHaveTextContent("Copy the key"),
    );

    fireEvent.click(
      await screen.findByRole("button", { name: "Copy public key" }),
    );

    await waitFor(() =>
      expect(currentPoint(card)).toHaveTextContent("Add it on GitHub"),
    );
  });

  it("creates the state storage with one click, named after the environment", async () => {
    renderWizard({ onCreateEnvironment: vi.fn(), guided: true });
    fireEvent.change(await screen.findByPlaceholderText("e.g. production"), {
      target: { value: "guided" },
    });
    // The AWS key is chosen on its own (the default one).
    await screen.findByDisplayValue(SAVED_KEY);

    fireEvent.click(screen.getByRole("button", { name: /Create backend/ }));

    // The bucket name is previewed before it is created: wait for the outcome,
    // which replaces the preview.
    await screen.findByText("Backend created.");
    expect(
      screen.getByText("123456789012-terraform-guided"),
    ).toBeInTheDocument();
  });

  it("goes to the new environment after Create, where the push step is", async () => {
    const onCreateEnvironment = vi.fn().mockResolvedValue({ id: "env-9" });
    renderWizard({ onCreateEnvironment, guided: true });

    await createEnvironment({ guided: true });

    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(
        "/environments/env-9",
      ),
    );
  });

  it("without the guide, leaves the repository off and returns to the list", async () => {
    const onCreateEnvironment = vi.fn().mockResolvedValue({ id: "env-9" });
    renderWizard({ onCreateEnvironment, guided: false });

    await screen.findByRole("heading", { level: 1, name: "Basics" });
    expect(
      screen.queryByPlaceholderText("git@github.com:org/repo.git"),
    ).not.toBeInTheDocument();
    // The redesign has no progress box to give up: the stepper is the
    // wizard's progress, there with or without the guide.
    expect(
      screen.getByRole("navigation", { name: "Steps" }),
    ).toBeInTheDocument();
    // The default saved key is chosen for every new environment, guide or not.
    expect(await screen.findByDisplayValue(SAVED_KEY)).toBeInTheDocument();

    await createEnvironment();

    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(
        /^\/environments$/,
      ),
    );
  });

  // Start over empties a restored draft: in the guide the wizard is filled in
  // again (repository from step 2, state storage on, a new generated key),
  // and the old key's "copied" tick does not carry over to the new key.
  it("prefills again after Start over and forgets the discarded key's ticks", async () => {
    server.use(
      http.get("*/users/me/preferences", () =>
        HttpResponse.json({
          preferences: {
            onboarding: { repoUrl: "git@github.com:acme/infra.git" },
          },
        }),
      ),
    );
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
    });
    localStorage.setItem(
      "op-wizard-draft:mock-user-1",
      JSON.stringify({
        name: "half",
        globalPrefix: "half-",
        provider: "aws",
        region: "us-east-1",
        services: {},
        terraformBackend: { enabled: true, bucketName: "half-state" },
        gitRepository: {
          enabled: true,
          url: "git@github.com:acme/infra.git",
          branch: "main",
          sshKey: "",
        },
      }),
    );
    renderInShell();
    const card = await findCard();
    fireEvent.click(
      await screen.findByRole("button", { name: "Copy public key" }),
    );
    await waitFor(() =>
      expect(currentPoint(card)).toHaveTextContent("Add it on GitHub"),
    );

    fireEvent.click(screen.getByRole("button", { name: "Start over" }));

    expect(await screen.findByLabelText("Name")).toHaveValue("");
    expect(
      await screen.findByDisplayValue("git@github.com:acme/infra.git"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Create backend/ }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("tab", { name: "Generate in browser" }),
    ).toHaveAttribute("aria-selected", "true");
    await waitFor(() => expect(generateSshKeyPair).toHaveBeenCalledTimes(2));
    expect(
      await screen.findByText("This generated key is selected for saving."),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "guided" },
    });
    await screen.findByDisplayValue(SAVED_KEY);
    fireEvent.click(screen.getByRole("button", { name: /Create backend/ }));
    await screen.findByText("Backend created.");
    await waitFor(() =>
      expect(currentPoint(card)).toHaveTextContent("Copy the key"),
    );
  });
});
