import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { http, HttpResponse } from "msw";
import { vi } from "vitest";
import { server } from "../../../mocks/server";
import { RETURN_TO_KEY } from "../../../services/githubService";
import GithubCallbackPage from "../GithubCallbackPage";

function Probe() {
  return <p data-testid="location">{useLocation().pathname}</p>;
}

const renderAt = (url) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/github/callback" element={<GithubCallbackPage />} />
        <Route path="*" element={<Probe />} />
      </Routes>
    </MemoryRouter>,
  );

describe("GithubCallbackPage", () => {
  beforeEach(() => sessionStorage.clear());

  it("sends the code and state, then goes back to the wizard", async () => {
    sessionStorage.setItem(RETURN_TO_KEY, "/environments/create");
    let body;
    server.use(
      http.post("*/github/connect", async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ installations: [] }, { status: 201 });
      }),
    );
    renderAt(
      "/github/callback?github_code=c1&github_state=s1&installation_id=42&setup_action=install",
    );

    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(
        "/environments/create",
      ),
    );
    expect(body).toEqual({
      code: "c1",
      state: "s1",
      installationId: "42",
      setupAction: "install",
    });
  });

  it("goes back without connecting when GitHub sent no code", async () => {
    const connect = vi.fn();
    server.use(
      http.post("*/github/connect", () => {
        connect();
        return HttpResponse.json({});
      }),
    );
    renderAt("/github/callback?installation_id=42&setup_action=update");

    await waitFor(() =>
      expect(screen.getByTestId("location")).toHaveTextContent(
        "/environments/create",
      ),
    );
    expect(connect).not.toHaveBeenCalled();
  });

  it("says why when the connection fails", async () => {
    server.use(
      http.post("*/github/connect", () =>
        HttpResponse.json({ error: "The state has expired" }, { status: 400 }),
      ),
    );
    renderAt("/github/callback?github_code=c1&github_state=s1");

    expect(
      await screen.findByText("GitHub was not connected."),
    ).toBeInTheDocument();
    expect(screen.getByText("The state has expired")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back" })).toHaveAttribute(
      "href",
      "/environments/create",
    );
  });
});
