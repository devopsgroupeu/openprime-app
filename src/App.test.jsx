import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from "@testing-library/react";
import { http, HttpResponse } from "msw";
import App from "./App";
import { server } from "./mocks/server";
import { environments } from "./mocks/fixtures";

// jsdom cannot download: spies, so vi.restoreAllMocks() puts the real ones
// back for the next test.
const stubDownloads = () => {
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-url");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
};

// In mock mode (vitest runs with VITE_MOCK=true) the app auto-authenticates via
// the mock AuthProvider and loads its data from MSW — no real Keycloak/backend.
test("renders the authenticated app with mocked environments", async () => {
  render(<App />);

  // The app reaches the authenticated state and renders the mocked environments.
  expect(
    await screen.findByRole("link", { name: "demo-prod" }, { timeout: 3000 }),
  ).toBeInTheDocument();
});

test("renders the shell and opens the command palette with Cmd+K", async () => {
  render(<App />);
  await screen.findByRole("link", { name: "demo-prod" }, { timeout: 3000 });

  // Shell: sidebar nav; a list page has no breadcrumb (crumbs start at
  // depth 2, see AppLayout.test.jsx)
  const sidebar = document.querySelector('[data-slot="sidebar"]');
  expect(
    within(sidebar).getByRole("link", { name: "Environments" }),
  ).toHaveAttribute("aria-current", "page");
  expect(
    screen.queryByRole("navigation", { name: "Breadcrumb" }),
  ).not.toBeInTheDocument();

  fireEvent.keyDown(document, { key: "k", metaKey: true });

  const palette = await screen.findByRole("dialog");
  expect(
    within(palette).getByPlaceholderText(
      "Search environments or jump to a page",
    ),
  ).toBeInTheDocument();
  // Environments come from the already-loaded list
  expect(within(palette).getByText("demo-prod")).toBeInTheDocument();
  expect(within(palette).getByText("Add AWS credentials")).toBeInTheDocument();
});

test("a failed list load shows the server message and the error ID", async () => {
  server.use(
    http.get("*/environments", () =>
      HttpResponse.json(
        { error: "Database unavailable" },
        { status: 503, headers: { "X-Request-ID": "req-7" } },
      ),
    ),
  );
  render(<App />);

  expect(
    await screen.findByText(
      "Couldn't load environments.",
      {},
      { timeout: 3000 },
    ),
  ).toBeInTheDocument();
  expect(screen.getByText("Database unavailable")).toBeInTheDocument();
  expect(screen.getByText("req-7")).toBeInTheDocument();
});

test("a list load without a response shows no placeholder text", async () => {
  server.use(http.get("*/environments", () => HttpResponse.error()));
  render(<App />);

  expect(
    await screen.findByText(
      "Couldn't load environments.",
      {},
      { timeout: 3000 },
    ),
  ).toBeInTheDocument();
  expect(screen.queryByText("Failed to fetch")).toBeNull();
});

describe("environment jobs", () => {
  beforeEach(stubDownloads);
  afterEach(() => {
    vi.restoreAllMocks();
    window.history.pushState({}, "", "/");
  });

  test("the list shows the outcome of a job run on the detail page", async () => {
    window.history.pushState({}, "", "/environments/env-002");
    render(<App />);

    fireEvent.click(
      await screen.findByRole(
        "button",
        { name: "Generate repository" },
        { timeout: 3000 },
      ),
    );
    await screen.findByText("Repository generated and downloaded.");
    const sidebar = document.querySelector('[data-slot="sidebar"]');
    fireEvent.click(
      within(sidebar).getByRole("link", { name: "Environments" }),
    );

    const card = (
      await screen.findByRole("link", { name: "demo-staging" })
    ).closest("article");
    expect(within(card).getByText("Ready")).toBeInTheDocument();
  });
});

// Mock mode keeps what the session wrote, as the backend would: the list
// reloads on every visit and must not bring a deleted environment back.
test("a deleted environment stays deleted when the list opens again", async () => {
  window.history.pushState({}, "", "/environments");
  render(<App />);
  await screen.findByRole("link", { name: "demo-staging" }, { timeout: 3000 });
  fireEvent.pointerDown(
    screen.getByRole("button", { name: "More actions for demo-staging" }),
    { button: 0, ctrlKey: false },
  );
  fireEvent.click(await screen.findByRole("menuitem", { name: "Delete" }));
  const dialog = await screen.findByRole("alertdialog");
  fireEvent.change(
    within(dialog).getByLabelText("Type demo-staging to confirm"),
    {
      target: { value: "demo-staging" },
    },
  );
  fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
  await waitFor(() =>
    expect(screen.queryByRole("link", { name: "demo-staging" })).toBeNull(),
  );

  fireEvent.click(screen.getByRole("link", { name: "demo-prod" }));
  await screen.findByRole("heading", { level: 1, name: "demo-prod" });
  let reloaded = false;
  const onResponse = ({ request }) => {
    if (new URL(request.url).pathname.endsWith("/environments"))
      reloaded = true;
  };
  server.events.on("response:mocked", onResponse);
  try {
    fireEvent.click(
      within(document.querySelector('[data-slot="sidebar"]')).getByRole(
        "link",
        { name: "Environments" },
      ),
    );
    await waitFor(() => expect(reloaded).toBe(true));
    await screen.findByRole("link", { name: "demo-prod" });
    await waitFor(() =>
      expect(screen.queryByRole("link", { name: "demo-staging" })).toBeNull(),
    );
  } finally {
    server.events.removeListener("response:mocked", onResponse);
  }
  window.history.pushState({}, "", "/");
});

// A job can end after its page closed (push has no leave guard; generate can
// be left). The list reads the server again whenever it opens.
describe("environments list reload", () => {
  afterEach(() => window.history.pushState({}, "", "/"));

  const openList = () =>
    fireEvent.click(
      within(document.querySelector('[data-slot="sidebar"]')).getByRole(
        "link",
        { name: "Environments" },
      ),
    );
  const openStaging = async () => {
    window.history.pushState({}, "", "/environments/env-002");
    render(<App />);
    await screen.findByRole(
      "heading",
      { level: 1, name: "demo-staging" },
      { timeout: 3000 },
    );
  };

  test("loads the list once on the first visit", async () => {
    let loads = 0;
    server.use(
      http.get("*/environments", () => {
        loads += 1;
        return HttpResponse.json(environments);
      }),
    );
    window.history.pushState({}, "", "/environments");
    render(<App />);
    await screen.findByRole("link", { name: "demo-prod" }, { timeout: 3000 });
    // Nothing else is to happen: a short wait gives a second load its chance.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(loads).toBe(1);
  });

  test("reloads when the list opens again and shows the newer status", async () => {
    await openStaging();
    // demo-staging was generated after its page closed.
    server.use(
      http.get("*/environments", () =>
        HttpResponse.json(
          environments.map((env) =>
            env.id === "env-002"
              ? {
                  ...env,
                  status: "running",
                  last_generate_at: new Date().toISOString(),
                  last_generate_status: "succeeded",
                }
              : env,
          ),
        ),
      ),
    );
    openList();

    const card = (
      await screen.findByRole("link", { name: "demo-staging" })
    ).closest("article");
    await waitFor(() =>
      expect(within(card).getByText("Ready")).toBeInTheDocument(),
    );
  });

  test("keeps the current list while it reloads and when the reload fails", async () => {
    await openStaging();
    let answer;
    server.use(
      http.get(
        "*/environments",
        () => new Promise((resolve) => (answer = resolve)),
      ),
    );
    openList();

    // No skeleton: the list it has stays up while the reload runs.
    expect(
      await screen.findByRole("link", { name: "demo-staging" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("status", { name: "Loading" }),
    ).not.toBeInTheDocument();

    await waitFor(() => expect(answer).toBeDefined());
    answer(
      HttpResponse.json({ error: "Database unavailable" }, { status: 503 }),
    );
    // Nothing is to change: a short wait lets the failed reload land.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.getByRole("link", { name: "demo-staging" })).toBeVisible();
    expect(
      screen.queryByText("Couldn't load environments."),
    ).not.toBeInTheDocument();
  });
});

// The setup guide looks again when the tab comes back (from CloudShell or
// GitHub): a reload that fails there changes nothing on screen, as on main.
// It neither hides the guide nor closes the AWS dialog step 1 leads to (on
// Settings, Cloud credentials).
test("a failed quiet reload keeps the guide and its AWS dialog", async () => {
  let failing = false;
  let loads = 0;
  server.use(
    http.get("*/cloud-credentials", () =>
      HttpResponse.json({ credentials: [] }),
    ),
    http.get("*/environments", () => {
      loads += 1;
      return failing
        ? HttpResponse.json({ error: "Bad gateway" }, { status: 502 })
        : HttpResponse.json([]);
    }),
  );
  window.history.pushState({}, "", "/environments");
  try {
    render(<App />);
    const card = await screen.findByRole(
      "region",
      { name: "Get started" },
      { timeout: 3000 },
    );
    fireEvent.click(
      within(card).getByRole("button", { name: /Connect your AWS account/ }),
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Add credentials" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Connect your AWS account",
    });

    failing = true;
    const before = loads;
    document.dispatchEvent(new Event("visibilitychange"));
    await waitFor(() => expect(loads).toBe(before + 1));
    // Nothing is to change: a short wait lets the failed reload land.
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(dialog).toBeInTheDocument();
    // Behind the modal the card is aria-hidden, but still there.
    expect(
      screen.getByRole("region", { name: "Get started", hidden: true }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Couldn't load environments.")).toBeNull();
  } finally {
    window.history.pushState({}, "", "/");
  }
});

describe("palette on an environment page", () => {
  beforeEach(stubDownloads);
  afterEach(() => {
    vi.restoreAllMocks();
    // jsdom's navigator has no clipboard; a test adds one.
    delete navigator.clipboard;
    window.history.pushState({}, "", "/");
  });

  const openPalette = async () => {
    fireEvent.keyDown(document, { key: "k", metaKey: true });
    const palette = await screen.findByRole("dialog");
    return within(palette).getByRole("group", { name: "This environment" });
  };

  test("offers the environment's own actions and runs them", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    window.history.pushState({}, "", "/environments/env-002");
    render(<App />);
    await screen.findByRole(
      "heading",
      { level: 1, name: "demo-staging" },
      { timeout: 3000 },
    );

    let group = await openPalette();
    expect(
      within(group)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual([
      "Edit environment",
      "Generate repository",
      "Copy environment ID",
    ]);
    fireEvent.click(
      within(group).getByRole("option", { name: "Copy environment ID" }),
    );
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("env-002"));

    group = await openPalette();
    fireEvent.click(
      within(group).getByRole("option", { name: "Generate repository" }),
    );
    expect(
      await screen.findByText("Repository generated and downloaded."),
    ).toBeInTheDocument();

    group = await openPalette();
    fireEvent.click(
      within(group).getByRole("option", { name: "Edit environment" }),
    );
    await waitFor(() =>
      expect(window.location.pathname).toBe("/environments/env-002/edit"),
    );
  });

  test("disables Generate repository while a job runs", async () => {
    server.use(
      http.get("*/jobs/:jobId", ({ params }) =>
        HttpResponse.json({ id: params.jobId, status: "running" }),
      ),
    );
    window.history.pushState({}, "", "/environments/env-002");
    render(<App />);
    fireEvent.click(
      await screen.findByRole(
        "button",
        { name: "Generate repository" },
        { timeout: 3000 },
      ),
    );
    await screen.findByRole("button", { name: /Generating/ });

    const group = await openPalette();
    expect(
      within(group).getByRole("option", { name: "Generate repository" }),
    ).toHaveAttribute("aria-disabled", "true");
    expect(
      within(group).getByRole("option", { name: "Copy environment ID" }),
    ).not.toHaveAttribute("aria-disabled", "true");
  });

  test("has no environment actions elsewhere", async () => {
    render(<App />);
    await screen.findByRole("link", { name: "demo-prod" }, { timeout: 3000 });
    fireEvent.keyDown(document, { key: "k", metaKey: true });
    const palette = await screen.findByRole("dialog");
    expect(
      within(palette).queryByRole("group", { name: "This environment" }),
    ).not.toBeInTheDocument();
  });
});

describe("settings routes", () => {
  afterEach(() => window.history.pushState({}, "", "/"));

  test.each(["/settings", "/settings/unknown"])(
    "%s lands on the Account tab",
    async (path) => {
      window.history.pushState({}, "", path);
      render(<App />);

      expect(
        await screen.findByRole(
          "heading",
          { level: 1, name: "Account" },
          { timeout: 3000 },
        ),
      ).toBeInTheDocument();
      expect(window.location.pathname).toBe("/settings/account");
    },
  );
});

describe("unknown routes", () => {
  afterEach(() => window.history.pushState({}, "", "/"));

  test("an unknown URL shows Page not found inside the shell", async () => {
    window.history.pushState({}, "", "/does-not-exist");
    render(<App />);

    expect(
      await screen.findByRole(
        "heading",
        { level: 1, name: "Page not found" },
        { timeout: 3000 },
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(document.querySelector('[data-slot="sidebar"]')).not.toBeNull();
    expect(
      screen.getByRole("link", { name: "Back to environments" }),
    ).toHaveAttribute("href", "/environments");
  });

  test("/environments/new opens the create wizard", async () => {
    window.history.pushState({}, "", "/environments/new");
    render(<App />);

    expect(
      await screen.findByRole(
        "heading",
        { level: 1, name: "Basics" },
        { timeout: 3000 },
      ),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe("/environments/create");
  });
});

describe("document title", () => {
  afterEach(() => window.history.pushState({}, "", "/"));

  // WCAG 2.4.2: "<h1> - OpenPrime"; the wizard names the task, not the step.
  test.each([
    ["/environments", "Environments - OpenPrime"],
    ["/environments/env-001", "demo-prod - OpenPrime"],
    ["/settings/preferences", "Preferences - OpenPrime"],
    ["/environments/create", "New environment - OpenPrime"],
    ["/environments/env-001/edit", "Edit demo-prod - OpenPrime"],
    ["/does-not-exist", "Page not found - OpenPrime"],
  ])("%s is titled %s", async (path, title) => {
    window.history.pushState({}, "", path);
    render(<App />);

    await waitFor(() => expect(document.title).toBe(title), {
      timeout: 3000,
    });
  });
});
