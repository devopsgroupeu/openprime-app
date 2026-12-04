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

// The setup guide as a page (/get-started): the progress, then the five steps
// as expandable rows with each step's body. Driven by the real
// OnboardingProvider over MSW, with the shell's GuideHost for the deploy
// dialog and the highlight.

const REPO = "git@github.com:acme/infra.git";
const KEY = [{ id: "cred-1", provider: "aws" }];
const PUSHED = {
  id: "env-1",
  git_repository: { url: REPO },
  last_push_status: "succeeded",
};

let saved;
function serve({ credentials = [], onboarding } = {}) {
  saved = [];
  server.use(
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

const findCard = () =>
  screen.findByRole("region", { name: "Set up OpenPrime" });
// A step's row: the button in its h3.
const row = (card, title) =>
  within(card).getByRole("button", { name: new RegExp(title) });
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
      screen.getByText("Five steps from sign-up to a running environment."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("status", { name: "Loading your setup steps" }),
    ).toHaveAttribute("aria-busy", "true");
    expect(
      screen.queryByRole("region", { name: "Set up OpenPrime" }),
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

  it("lists the five steps with what is done and where the user is", async () => {
    serve({ credentials: KEY });
    render(page());

    const card = await findCard();
    expect(hero()).toHaveTextContent("1 / 5 steps done");
    expect(card).toHaveTextContent("1 / 5");
    expect(card).toHaveTextContent("20% done");
    expect(
      within(card)
        .getAllByRole("heading", { level: 3 })
        .map((h) => h.textContent.trim()),
    ).toEqual([
      "Connect your AWS account",
      "Create an empty repository on GitHub",
      "Describe your environment",
      "Send the code to your repository",
      "Start the deployment",
    ]);

    const aws = row(card, "Connect your AWS account");
    expect(aws).toHaveAccessibleName("Done Connect your AWS account");
    expect(aws).not.toHaveAttribute("aria-current");

    const repo = row(card, "Create an empty repository on GitHub");
    expect(repo).toHaveAccessibleName("Create an empty repository on GitHub");
    expect(repo).toHaveAttribute("aria-current", "step");

    for (const title of [
      "Describe your environment",
      "Send the code to your repository",
      "Start the deployment",
    ]) {
      expect(row(card, title)).toHaveAccessibleName(title);
      expect(row(card, title)).not.toHaveAttribute("aria-current");
    }
  });

  it("opens the current step on load, with its body", async () => {
    serve({ credentials: KEY });
    render(page());

    const card = await findCard();
    expect(row(card, "Create an empty repository on GitHub")).toHaveAttribute(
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
    // Step 2's body: Open GitHub (a new tab), the address form and the note.
    expect(
      within(card).getByRole("link", { name: /Open GitHub/ }),
    ).toHaveAttribute("href", "https://github.com/new");
    expect(
      within(card).getByLabelText(
        /Created it\? Paste the address from your browser/,
      ),
    ).toBeInTheDocument();
    expect(card).toHaveTextContent(/Already have one\? Paste its address/);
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
    expect(row(card, "Create an empty repository on GitHub")).toHaveAttribute(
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

  it("still lists every step once the guide is done, all of them done", async () => {
    serve({ credentials: KEY, onboarding: { deployed: true } });
    render(page({ environments: [PUSHED] }));

    const card = await findCard();
    expect(hero()).toHaveTextContent("5 / 5 steps done");
    expect(card).toHaveTextContent("100% done");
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
  });

  it("opens the next step when the repository address is saved here", async () => {
    serve({ credentials: KEY });
    render(page());
    const card = await findCard();

    fireEvent.change(
      within(card).getByLabelText(
        /Created it\? Paste the address from your browser/,
      ),
      { target: { value: "https://github.com/acme/infra" } },
    );
    fireEvent.click(within(card).getByRole("button", { name: "Continue" }));

    await waitFor(() =>
      expect(row(card, "Describe your environment")).toHaveAttribute(
        "aria-current",
        "step",
      ),
    );
    expect(saved).toEqual([{ onboarding: { repoUrl: REPO } }]);
    const repo = row(card, "Create an empty repository on GitHub");
    expect(repo).toHaveAccessibleName(
      "Done Create an empty repository on GitHub",
    );
    // The focus stays on the step's row, not on the form that went away.
    expect(repo).toHaveFocus();
    expect(row(card, "Describe your environment")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(
      within(card).getByRole("button", { name: "Create environment" }),
    ).toBeInTheDocument();
  });

  // The sidebar card's row for step 2 leads here and rings the page's
  // address field, the only one on screen (the highlight finds it by its
  // data-guide); its label and error stay its own.
  it("keeps one address field, the one the sidebar card's row highlights", async () => {
    serve({ credentials: KEY });
    render(page({ sidebarCard: true }));
    const card = await findCard();
    const sidebar = await screen.findByRole("region", { name: "Get started" });

    fireEvent.click(
      within(sidebar).getByRole("button", {
        name: /Create an empty repository on GitHub/,
      }),
    );
    const label = /Created it\? Paste the address from your browser/;
    expect(screen.getAllByLabelText(label)).toHaveLength(1);
    const field = within(card).getByLabelText(label);
    const targets = document.querySelectorAll('[data-guide="repo-address"]');
    expect(targets).toHaveLength(1);
    expect(targets[0]).toBe(field);
    expect(row(card, "Create an empty repository on GitHub")).toHaveAttribute(
      "aria-expanded",
      "true",
    );

    fireEvent.change(field, { target: { value: "infra" } });
    fireEvent.click(within(card).getByRole("button", { name: "Continue" }));
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(field).toHaveAccessibleDescription(
      /That is not a repository address/,
    );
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
    expect(row(card, "Create an empty repository on GitHub")).toHaveAttribute(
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
      "Do step 2 first: Create an empty repository on GitHub.",
    );
    expect(callout).toHaveAttribute("data-variant", "neutral");
    // The row's only action besides its own trigger.
    expect(
      within(step)
        .getAllByRole("button")
        .map((button) => button.textContent.trim()),
    ).toEqual(["Describe your environment", "Go to step 2"]);

    fireEvent.click(within(step).getByRole("button", { name: "Go to step 2" }));
    // Step 2's click: its tour on this page, from Open GitHub.
    expect(
      await screen.findByRole(
        "dialog",
        { name: "Create the repository on GitHub" },
        { timeout: 3000 },
      ),
    ).toBeInTheDocument();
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

  it("gives the current step one primary, and step 2's shows how on this page", async () => {
    serve({ credentials: KEY });
    render(page());
    const card = await findCard();
    const step = row(card, "Create an empty repository on GitHub").closest(
      "li",
    );

    expect(primaries(step)).toEqual(["Show me how"]);
    // Open GitHub and Continue stay, both secondary.
    expect(
      within(step).getByRole("link", { name: /Open GitHub/ }),
    ).toHaveAttribute("data-variant", "secondary");
    expect(
      within(step).getByRole("button", { name: "Continue" }),
    ).toHaveAttribute("data-variant", "secondary");
    expect(step).toHaveTextContent("On GitHub, then here");

    fireEvent.click(within(step).getByRole("button", { name: "Show me how" }));
    const highlight = await screen.findByRole(
      "dialog",
      { name: "Create the repository on GitHub" },
      { timeout: 3000 },
    );
    expect(highlight).toHaveTextContent("1 of 3");
    // Escape gives the focus back to the step's row.
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() =>
      expect(row(card, "Create an empty repository on GitHub")).toHaveFocus(),
    );
  });

  it("names each current step's primary after its action", async () => {
    const cases = [
      [{}, [], "Connect your AWS account", "Connect AWS"],
      [
        { credentials: KEY, onboarding: { repoUrl: REPO } },
        [],
        "Describe your environment",
        "Create environment",
      ],
      [
        { credentials: KEY },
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
        { credentials: KEY },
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
    serve({ credentials: KEY });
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

    serve({ credentials: KEY });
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
    fireEvent.click(row(card, "Create an empty repository on GitHub"));
    expect(
      row(card, "Create an empty repository on GitHub").closest("li"),
    ).toHaveTextContent(`Saved address: ${REPO}`);
    fireEvent.click(row(card, "Describe your environment"));
    expect(
      within(card).getByRole("link", { name: "You find it in Environments." }),
    ).toHaveAttribute("href", "/environments");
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
      "Do step 2 first: Create an empty repository on GitHub.",
    );
    expect(
      row(card, "Create an empty repository on GitHub"),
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
          "Copy the key",
          "Add it on GitHub",
          "Click Create environment",
        ],
      ],
      [
        { credentials: KEY },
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
        { credentials: KEY },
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

    // Step 2's form is the row itself.
    serve({ credentials: KEY });
    render(page());
    const card = await findCard();
    expect(
      within(
        row(card, "Create an empty repository on GitHub").closest("li"),
      ).queryByRole("list", { name: "What you will do" }),
    ).toBeNull();
  });

  // On a phone the saved address moves to its own line instead of breaking
  // inside "infra.git".
  it("wraps the saved address as a whole where it can", async () => {
    serve({ credentials: KEY, onboarding: { repoUrl: REPO } });
    render(page());
    const card = await findCard();
    fireEvent.click(row(card, "Create an empty repository on GitHub"));
    const address = within(card).getByText(REPO);
    expect(address).toHaveClass("wrap-anywhere");
    expect(address).not.toHaveClass("break-all");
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
