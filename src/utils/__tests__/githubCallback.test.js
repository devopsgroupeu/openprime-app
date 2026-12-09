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
