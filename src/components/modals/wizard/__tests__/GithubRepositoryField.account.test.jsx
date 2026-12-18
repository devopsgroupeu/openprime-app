import { fireEvent, render, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { useState } from "react";
import { MemoryRouter } from "react-router";
import { server } from "../../../../mocks/server";
import GithubRepositoryField from "../basic-config/GithubRepositoryField";
import {
  openInstallPage,
  startConnect,
} from "../../../../services/githubService";

vi.mock("../../../../services/githubService", async (importOriginal) => ({
  ...(await importOriginal()),
  openInstallPage: vi.fn(() => Promise.resolve()),
  startConnect: vi.fn(() => new Promise(() => {})),
}));

const account = (id, accountLogin) => ({
  id,
  installationId: id.length,
  accountLogin,
  accountType: "User",
  repositorySelection: "selected",
  githubUserLogin: "demo",
  revoked: false,
  settingsUrl: `https://github.com/settings/installations/${id.length}`,
});

const picked = {
  enabled: true,
  provider: "github-app",
  installationId: "inst-mock-1",
  owner: "openprime",
  name: "demo-infra",
  url: "git@github.com:openprime/demo-infra.git",
  branch: "main",
};

function Harness({ initial, isEditMode }) {
  const [git, setGit] = useState(initial);
  return (
    <MemoryRouter initialEntries={["/environments/env-1/edit"]}>
      <GithubRepositoryField
        git={git}
        onPick={(next) => setGit((prev) => ({ ...prev, ...next }))}
        isEditMode={isEditMode}
      />
      <output data-testid="picked">{git.name || "none"}</output>
    </MemoryRouter>
  );
}

const renderField = (initial = picked, props = {}) =>
  render(<Harness initial={initial} {...props} />);

describe("GithubRepositoryField accounts", () => {
  beforeEach(() => {
    vi.mocked(openInstallPage).mockClear();
    vi.mocked(startConnect).mockClear();
  });

  it("shows the connected account with Add account and Disconnect", async () => {
    renderField();
    expect(await screen.findByText("openprime")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Add account" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Disconnect" }),
    ).toBeInTheDocument();
  });

  it("opens GitHub in a new tab from Add account, then refreshes the accounts here", async () => {
    renderField(picked, { isEditMode: true });
    fireEvent.click(await screen.findByRole("button", { name: "Add account" }));
    expect(openInstallPage).toHaveBeenCalledWith("/environments/env-1/edit");
    fireEvent.click(
      await screen.findByRole("button", { name: "Refresh accounts" }),
    );
    expect(startConnect).toHaveBeenCalledWith("/environments/env-1/edit");
    expect(
      screen.getByText(/This leaves the page: save your other changes first\./),
    ).toBeInTheDocument();
  });

  it("disconnects after confirming, unpicks the repository and offers Connect again", async () => {
    let deleted = null;
    server.use(
      http.delete("*/github/installations/:id", ({ params }) => {
        deleted = params.id;
        return HttpResponse.json({
          settingsUrl: "https://github.com/settings/installations/4242",
        });
      }),
    );
    renderField();
    fireEvent.click(await screen.findByRole("button", { name: "Disconnect" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(
      within(dialog).getByText("Disconnect openprime?"),
    ).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Disconnect" }));

    expect(
      await screen.findByRole("button", { name: "Connect GitHub" }),
    ).toBeInTheDocument();
    expect(deleted).toBe("inst-mock-1");
    expect(screen.getByTestId("picked")).toHaveTextContent("none");
    expect(
      screen.getByRole("link", { name: "uninstall it on GitHub" }),
    ).toHaveAttribute("href", "https://github.com/settings/installations/4242");
  });

  // Review 2026-12-18: the dialog said only that the repository is unpicked,
  // while Disconnect removes the connection for every environment at once.
  it("says, when editing, that Disconnect applies to every environment and is not undone by Cancel", async () => {
    renderField(picked, { isEditMode: true });
    fireEvent.click(await screen.findByRole("button", { name: "Disconnect" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent(
      "OpenPrime stops using this GitHub account right away, for every environment.",
    );
    expect(dialog).toHaveTextContent(
      "Cancelling this edit does not bring it back.",
    );
  });

  it("moves to the next account when one of two is disconnected", async () => {
    server.use(
      http.get("*/github/installations", () =>
        HttpResponse.json({
          installations: [
            account("inst-mock-1", "openprime"),
            account("inst-personal", "someone"),
          ],
        }),
      ),
    );
    renderField();
    const select = await screen.findByRole("combobox", {
      name: "GitHub account",
    });
    expect(select).toHaveValue("inst-mock-1");
    fireEvent.click(screen.getByRole("button", { name: "Disconnect" }));
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Disconnect",
      }),
    );
    expect(
      await screen.findByText(/Disconnected openprime\./),
    ).toBeInTheDocument();
    expect(screen.getByText("someone")).toBeInTheDocument();
    expect(
      screen.queryByRole("combobox", { name: "GitHub account" }),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("picked")).toHaveTextContent("none");
  });
});
