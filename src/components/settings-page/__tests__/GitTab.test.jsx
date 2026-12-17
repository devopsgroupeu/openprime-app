import { fireEvent, render, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { server } from "../../../mocks/server";
import { startInstall } from "../../../services/githubService";
import GitTab from "../GitTab";

vi.mock("../../../services/githubService", async (importOriginal) => ({
  ...(await importOriginal()),
  startInstall: vi.fn(() => new Promise(() => {})),
}));

describe("GitTab", () => {
  beforeEach(() => {
    vi.mocked(startInstall).mockClear();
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

  it("adds an account through GitHub and comes back to this tab", async () => {
    render(<GitTab />);
    fireEvent.click(await screen.findByRole("button", { name: "Add account" }));
    expect(startInstall).toHaveBeenCalledWith("/settings/git");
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
