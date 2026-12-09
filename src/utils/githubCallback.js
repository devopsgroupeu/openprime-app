// GitHub comes back to /github/callback?code&state. keycloak-js logs in with
// the current address as its redirect_uri, and Keycloak refuses one with a
// `code` or `state` query parameter (OAuth's own names). So before Keycloak
// starts, the two are renamed in place; the callback page reads the new names.

export const GITHUB_CALLBACK_PATH = "/github/callback";

const RENAMED = { code: "github_code", state: "github_state" };

export function renameGithubCallbackParams(
  location = window.location,
  history = window.history,
) {
  if (location.pathname !== GITHUB_CALLBACK_PATH) return;
  const params = new URLSearchParams(location.search);
  const present = Object.keys(RENAMED).filter((name) => params.has(name));
  if (present.length === 0) return;
  for (const name of present) {
    const value = params.get(name);
    params.delete(name);
    params.set(RENAMED[name], value);
  }
  history.replaceState(
    history.state,
    "",
    `${location.pathname}?${params.toString()}${location.hash}`,
  );
}
