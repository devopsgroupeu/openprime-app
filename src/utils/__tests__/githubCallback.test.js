import { describe, expect, it, vi } from "vitest";
import { renameGithubCallbackParams } from "../githubCallback";

const at = (href) => {
  const url = new URL(href);
  return {
    location: { pathname: url.pathname, search: url.search, hash: url.hash },
    history: { state: { idx: 0 }, replaceState: vi.fn() },
  };
};

// Keycloak refuses a redirect_uri with a `code` or `state` query parameter
// (OAuth's own names), and keycloak-js logs in with the current address as
// its redirect_uri. GitHub returns to the callback with both.
describe("renameGithubCallbackParams", () => {
  it("renames GitHub's code and state before Keycloak sees them", () => {
    const { location, history } = at(
      "http://localhost:3000/github/callback?code=c1&installation_id=42&setup_action=install&state=s.1_x",
    );

    renameGithubCallbackParams(location, history);

    expect(history.replaceState).toHaveBeenCalledWith(
      { idx: 0 },
      "",
      "/github/callback?installation_id=42&setup_action=install&github_code=c1&github_state=s.1_x",
    );
  });

  // Reported 2026-12-09: GitHub also sends `iss` (RFC 9207), and Keycloak
  // refuses that too ("contains forbidden OIDC parameter 'iss'").
  it("renames GitHub's iss as well", () => {
    const { location, history } = at(
      "http://localhost:3000/github/callback?code=c1&state=s1&iss=https%3A%2F%2Fgithub.com%2Flogin%2Foauth",
    );

    renameGithubCallbackParams(location, history);

    const [, , url] = history.replaceState.mock.calls[0];
    const params = new URLSearchParams(url.split("?")[1]);
    expect([...params.keys()]).toEqual([
      "github_code",
      "github_state",
      "github_iss",
    ]);
    expect(params.get("github_iss")).toBe("https://github.com/login/oauth");
  });

  // A cancelled authorization comes back with error and error_description.
  it("renames GitHub's error parameters", () => {
    const { location, history } = at(
      "http://localhost:3000/github/callback?error=access_denied&error_description=denied&error_uri=x&state=s1",
    );

    renameGithubCallbackParams(location, history);

    const [, , url] = history.replaceState.mock.calls[0];
    expect(url).toBe(
      "/github/callback?github_error=access_denied&github_error_description=denied&github_error_uri=x&github_state=s1",
    );
  });

  it("leaves every other page alone", () => {
    const { location, history } = at(
      "http://localhost:3000/environments?code=c1&state=s1",
    );
    renameGithubCallbackParams(location, history);
    expect(history.replaceState).not.toHaveBeenCalled();
  });

  it("leaves a callback that has nothing to rename alone", () => {
    const { location, history } = at(
      "http://localhost:3000/github/callback?github_code=c1&github_state=s1",
    );
    renameGithubCallbackParams(location, history);
    expect(history.replaceState).not.toHaveBeenCalled();
  });
});
