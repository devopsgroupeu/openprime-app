import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Callout } from "@/components/shared/callout";
import { PageHeader } from "@/components/shared/page-header";
import { PageShell } from "@/components/shared/page-shell";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { serverMessage } from "@/lib/describe-error";
import {
  RETURN_TO_KEY,
  connectGithub,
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

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const returnTo = takeReturnTo();
    const code = params.get("github_code");
    const state = params.get("github_state");

    // Back from GitHub without a code (installation settings saved, or the
    // user cancelled): nothing to connect.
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
      {failure ? (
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
