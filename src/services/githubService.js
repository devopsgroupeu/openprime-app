import authService from "./authService";

// The OpenPrime GitHub App (backend /api/github). The wizard connects GitHub
// and picks or creates the repository with it; OpenPrime then pushes with the
// App, so no deploy key is entered by hand.

export const RETURN_TO_KEY = "openprime.github.returnTo";

export const githubStatus = () =>
  authService.get("/github/status").then((res) => Boolean(res?.enabled));

// The wizard picks from working connections only; Settings > Git also lists
// revoked ones (uninstalled or suspended on GitHub) so they can be removed.
export const listInstallations = ({ includeRevoked = false } = {}) =>
  authService
    .get("/github/installations")
    .then((res) =>
      (res.installations || []).filter((i) => includeRevoked || !i.revoked),
    );

// What Disconnect does, for its confirmation in the wizard and in Settings.
export const DISCONNECT_DESCRIPTION =
  "OpenPrime stops using this GitHub account right away, for every environment. Environments that push to its repositories need another repository picked. The App stays installed on GitHub until you uninstall it there.";

export const listRepositories = (installationId) =>
  authService
    .get(`/github/installations/${installationId}/repositories`)
    .then((res) => res.repositories || []);

export const createRepository = (installationId, name) =>
  authService
    .post(`/github/installations/${installationId}/repositories`, { name })
    .then((res) => res.repository);

export const connectGithub = (body) =>
  authService.post("/github/connect", body);

// Forget a connection in OpenPrime; the App stays installed on GitHub, at
// `settingsUrl`.
export const removeInstallation = (installationId) =>
  authService.delete(`/github/installations/${installationId}`);

// The SSH address Argo CD pulls with; the push itself goes through the App.
export const sshAddress = (owner, name) =>
  `git@github.com:${owner}/${name}.git`;

// Only a path inside the app is a place to come back to.
export const safeReturnTo = (value) =>
  typeof value === "string" && /^\/(?!\/)/.test(value)
    ? value
    : "/environments/create";

// Leave for GitHub (authorize, and install when the App is not installed
// yet); GitHub comes back to /github/callback, which returns to `returnTo`.
export async function startConnect(returnTo) {
  const { url } = await authService.get("/github/authorize-url");
  try {
    sessionStorage.setItem(RETURN_TO_KEY, returnTo);
  } catch {
    /* private mode: the callback returns to the wizard */
  }
  window.location.assign(url);
}

// Install the App on one more GitHub account, in a new tab: GitHub's install
// page lists the user's accounts, and for one that already has the App it
// opens that installation's settings, which never come back here. OpenPrime
// stays open and picks the account up with Refresh accounts (startConnect).
// The tab opens before the request so a popup blocker lets it through, and
// starts with a copy of this tab's session storage: one GitHub sends back
// (a newly installed account) returns to `returnTo`, not the wizard.
export async function openInstallPage(returnTo) {
  try {
    sessionStorage.setItem(RETURN_TO_KEY, returnTo);
  } catch {
    /* private mode: that tab returns to the wizard */
  }
  const tab = window.open("", "_blank");
  try {
    sessionStorage.removeItem(RETURN_TO_KEY);
  } catch {
    /* nothing was stored */
  }
  try {
    const { url } = await authService.get("/github/install-url");
    if (tab) {
      tab.opener = null;
      tab.location.href = url;
    } else {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  } catch (error) {
    tab?.close();
    throw error;
  }
}

export function takeReturnTo() {
  try {
    const value = sessionStorage.getItem(RETURN_TO_KEY);
    sessionStorage.removeItem(RETURN_TO_KEY);
    return safeReturnTo(value);
  } catch {
    return safeReturnTo(null);
  }
}
