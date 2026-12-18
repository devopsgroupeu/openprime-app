import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Callout } from "@/components/shared/callout";
import { PageHeader } from "@/components/shared/page-header";
import { PageShell } from "@/components/shared/page-shell";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { serverMessage } from "@/lib/describe-error";
import { useOnboarding } from "../../contexts/OnboardingContext";
import {
  RETURN_TO_KEY,
  connectGithub,
  startConnect,
  takeReturnTo,
} from "../../services/githubService";

/**
 * Where GitHub sends the browser back after authorizing (and installing) the
 * OpenPrime App. index.jsx has renamed `code` and `state` to `github_code` and
 * `github_state` for Keycloak. The backend checks the state and stores the
 * connection, then the user goes back to the wizard they came from. The code
 * is single use, so the request runs once (also in StrictMode).
 */
export default function GithubCallbackPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const started = useRef(false);
  const [failure, setFailure] = useState(null);
  const [requested, setRequested] = useState(null);
  // The setup guide loaded while this page connected: it looks again, so
  // Connect GitHub shows as done where the user goes back to.
  const refreshGuide = useOnboarding()?.refresh;

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const returnTo = takeReturnTo();
    const code = params.get("github_code");
    const state = params.get("github_state");

    // An organization member asked an owner to install the App: nothing to
    // connect until the owner approves.
    if (params.get("setup_action") === "request") {
      setRequested({ returnTo });
      return;
    }

    // Back from GitHub's install page without a code: the App was installed
    // on, or changed for, an account that already had it (Add account), and
    // GitHub only sends a code from its sign-in. Signing in again comes
    // straight back with one, and connecting with it stores every account.
    const setupAction = params.get("setup_action");
    if ((!code || !state) && ["install", "update"].includes(setupAction)) {
      startConnect(returnTo).catch(() => navigate(returnTo, { replace: true }));
      return;
    }

    // Back without a code otherwise (the user cancelled): nothing to connect.
    if (!code || !state) {
      navigate(returnTo, { replace: true });
      return;
    }

    connectGithub({
      code,
      state,
      installationId: params.get("installation_id") || undefined,
      setupAction: params.get("setup_action") || undefined,
    })
      .then((res) => {
        // Authorized, but the App is installed nowhere yet: install it once,
        // GitHub comes back here with a new code.
        if (res?.needsInstall && res.installUrl) {
          try {
            sessionStorage.setItem(RETURN_TO_KEY, returnTo);
          } catch {
            /* the wizard is the fallback anyway */
          }
          window.location.assign(res.installUrl);
          return;
        }
        refreshGuide?.();
        navigate(returnTo, { replace: true });
      })
      .catch((error) =>
        setFailure({ message: serverMessage(error), returnTo }),
      );
    // Once: the code cannot be used twice.
  }, []);

  return (
    <PageShell width="detail">
      <PageHeader title="Connect GitHub" />
      {requested ? (
        <div className="flex flex-col items-start gap-3">
          <Callout variant="info" title="Installation requested.">
            An owner of the organization has to approve the OpenPrime GitHub
            App. GitHub has asked them. Connect GitHub again once they have.
          </Callout>
          <Button asChild variant="secondary">
            <Link to={requested.returnTo}>Back</Link>
          </Button>
        </div>
      ) : failure ? (
        <div className="flex flex-col items-start gap-3">
          <Callout variant="error" title="GitHub was not connected.">
            {failure.message}
          </Callout>
          <Button asChild variant="secondary">
            <Link to={failure.returnTo}>Back</Link>
          </Button>
        </div>
      ) : (
        <p
          role="status"
          className="flex items-center gap-2 text-sm text-muted-foreground"
        >
          <Spinner aria-hidden />
          Connecting GitHub...
        </p>
      )}
    </PageShell>
  );
}
