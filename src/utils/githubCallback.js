// GitHub comes back to /github/callback?code&state&iss. keycloak-js logs in
// with the current address as its redirect_uri, and Keycloak refuses one
// that carries OAuth's own callback parameters ("contains forbidden OIDC
// parameter"). So before Keycloak starts, they get a `github_` prefix in
// place; the callback page reads the new names.

export const GITHUB_CALLBACK_PATH = "/github/callback";

// What GitHub may send that Keycloak refuses: the code, its state, the issuer
// (RFC 9207) and the error of a cancelled authorization.
const OAUTH_PARAMS = new Set([
  "code",
  "state",
  "iss",
  "session_state",
  "error",
  "error_description",
  "error_uri",
]);

export function renameGithubCallbackParams(
  location = window.location,
  history = window.history,
) {
  if (location.pathname !== GITHUB_CALLBACK_PATH) return;
  const params = new URLSearchParams(location.search);
  const present = [...params.entries()].filter(([name]) =>
    OAUTH_PARAMS.has(name),
  );
  if (present.length === 0) return;
  for (const [name, value] of present) {
    params.delete(name);
    params.append(`github_${name}`, value);
  }
  history.replaceState(
    history.state,
    "",
    `${location.pathname}?${params.toString()}${location.hash}`,
  );
}
