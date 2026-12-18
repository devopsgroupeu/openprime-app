import { fireEvent, render, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { server } from "../../../mocks/server";
import { openInstallPage, startConnect } from "../../../services/githubService";
import GitTab from "../GitTab";

vi.mock("../../../services/githubService", async (importOriginal) => ({
  ...(await importOriginal()),
  openInstallPage: vi.fn(() => Promise.resolve()),
  startConnect: vi.fn(() => new Promise(() => {})),
}));

describe("GitTab", () => {
  beforeEach(() => {
    vi.mocked(openInstallPage).mockClear();
    vi.mocked(startConnect).mockClear();
  });

  it("lists the connected GitHub accounts with a link to their settings", async () => {
    render(<GitTab />);
    expect(await screen.findByText("openprime")).toBeInTheDocument();
    expect(screen.getByText("Organization")).toBeInTheDocument();
    expect(
      screen.getByText("Selected repositories, connected by demo"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Manage openprime on GitHub" }),
    ).toHaveAttribute("href", "https://github.com/settings/installations/4242");
  });

  // Found 2026-12-17: GitHub's install page for an account that already had
  // the App opened its settings and never came back to OpenPrime.
  it("opens GitHub in a new tab, then refreshes the accounts by signing in again", async () => {
    render(<GitTab />);
    fireEvent.click(await screen.findByRole("button", { name: "Add account" }));
    expect(openInstallPage).toHaveBeenCalledWith("/settings/git");
    expect(await screen.findByRole("status")).toHaveTextContent(
      "GitHub opened in a new tab.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Refresh accounts" }));
    expect(startConnect).toHaveBeenCalledWith("/settings/git");
  });

  it("says why GitHub's install page did not open", async () => {
    vi.mocked(openInstallPage).mockRejectedValueOnce({
      message: "GitHub App is not configured",
    });
    render(<GitTab />);
    fireEvent.click(await screen.findByRole("button", { name: "Add account" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "GitHub App is not configured",
    );
  });

  it("disconnects an account after confirming and points to GitHub to uninstall", async () => {
    let deleted = null;
    server.use(
      http.delete("*/github/installations/:id", ({ params }) => {
        deleted = params.id;
        return HttpResponse.json({
          settingsUrl: "https://github.com/settings/installations/4242",
        });
      }),
    );
    render(<GitTab />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Disconnect openprime" }),
    );
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Disconnect" }));

    expect(
      await screen.findByRole("button", { name: "Connect GitHub" }),
    ).toBeInTheDocument();
    expect(deleted).toBe("inst-mock-1");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Disconnected openprime.",
    );
    expect(
      screen.getByRole("link", { name: "uninstall it on GitHub" }),
    ).toHaveAttribute("href", "https://github.com/settings/installations/4242");
  });

  it("shows why a disconnect failed and keeps the account", async () => {
    server.use(
      http.delete("*/github/installations/:id", () =>
        HttpResponse.json({ error: "GitHub is unavailable" }, { status: 503 }),
      ),
    );
    render(<GitTab />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Disconnect openprime" }),
    );
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Disconnect",
      }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "GitHub is unavailable",
    );
    expect(screen.getByText("openprime")).toBeInTheDocument();
  });

  // Review 2026-12-18: a revoked connection listed like a working one.
  it("marks a connection removed on GitHub and still lets it be disconnected", async () => {
    server.use(
      http.get("*/github/installations", () =>
        HttpResponse.json({
          installations: [
            {
              id: "inst-gone",
              installationId: 7,
              accountLogin: "old-org",
              accountType: "Organization",
              repositorySelection: "selected",
              githubUserLogin: "demo",
              revoked: true,
              settingsUrl:
                "https://github.com/organizations/old-org/settings/installations/7",
            },
          ],
        }),
      ),
    );
    render(<GitTab />);
    expect(await screen.findByText("Removed on GitHub")).toBeInTheDocument();
    expect(
      screen.getByText(/The App was uninstalled or suspended on GitHub/),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Manage old-org on GitHub" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Disconnect old-org" }),
    ).toBeInTheDocument();
  });

  it("says Disconnect applies to every environment right away", async () => {
    render(<GitTab />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Disconnect openprime" }),
    );
    expect(await screen.findByRole("alertdialog")).toHaveTextContent(
      "OpenPrime stops using this GitHub account right away, for every environment.",
    );
  });

  it("says environments use SSH keys when the GitHub App is not set up", async () => {
    server.use(
      http.get("*/github/status", () => HttpResponse.json({ enabled: false })),
    );
    render(<GitTab />);
    expect(
      await screen.findByText("GitHub App not set up"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Add account" }),
    ).not.toBeInTheDocument();
  });
});
