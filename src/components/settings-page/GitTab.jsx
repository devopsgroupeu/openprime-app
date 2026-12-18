import { useEffect, useState } from "react";
import {
  ExternalLink,
  GitBranch,
  Plus,
  RefreshCw,
  TriangleAlert,
  Unplug,
} from "lucide-react";

import { gitLogo } from "../../config/logos";
import {
  DISCONNECT_DESCRIPTION,
  githubStatus,
  listInstallations,
  openInstallPage,
  removeInstallation,
  startConnect,
} from "../../services/githubService";
import { Callout } from "@/components/shared/callout";
import { ConfirmDestructiveDialog } from "@/components/shared/confirm-destructive-dialog";
import { LogoTile } from "@/components/shared/logo-tile";
import {
  SettingsRow,
  SettingsRowGroup,
  SettingsSection,
} from "@/components/shared/settings";
import { EmptyState, ErrorState } from "@/components/shared/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { serverMessage } from "@/lib/describe-error";

// GitHub comes back here after Connect, Refresh accounts and Add account.
const RETURN_TO = "/settings/git";

/**
 * The GitHub accounts OpenPrime uses through the GitHub App: add one (GitHub's
 * install page in a new tab, then Refresh accounts), open one's settings on
 * GitHub, or disconnect one. Without the App, environments push over SSH and
 * there is nothing to manage here.
 */
export default function GitTab() {
  const [enabled, setEnabled] = useState(null);
  const [installations, setInstallations] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [leaving, setLeaving] = useState(false);
  const [toDisconnect, setToDisconnect] = useState(null);
  const [disconnected, setDisconnected] = useState(null);
  const [installOpened, setInstallOpened] = useState(false);

  const load = () => {
    setLoadError(null);
    setInstallations(null);
    return githubStatus()
      .then((on) => {
        setEnabled(on);
        return on ? listInstallations({ includeRevoked: true }) : [];
      })
      .then(setInstallations)
      .catch((err) => setLoadError(err));
  };

  useEffect(() => {
    load();
  }, []);

  const leaveFor = (start) => async () => {
    setLeaving(true);
    setActionError(null);
    try {
      await start(RETURN_TO);
    } catch (err) {
      setLeaving(false);
      setActionError(serverMessage(err));
    }
  };

  const addAccount = async () => {
    setActionError(null);
    try {
      await openInstallPage(RETURN_TO);
      setInstallOpened(true);
    } catch (err) {
      setActionError(serverMessage(err));
    }
  };

  const disconnect = async () => {
    const target = toDisconnect;
    try {
      const res = await removeInstallation(target.id);
      setInstallations((list) => list.filter((i) => i.id !== target.id));
      setDisconnected({
        login: target.accountLogin,
        settingsUrl: res?.settingsUrl || target.settingsUrl,
      });
      setActionError(null);
    } catch (err) {
      setActionError(serverMessage(err));
    }
  };

  if (loadError) {
    return (
      <ErrorState
        thing="your GitHub accounts"
        message={serverMessage(loadError)}
        requestId={loadError?.requestId}
        onRetry={load}
      />
    );
  }

  if (enabled === null || installations === null) {
    return (
      <SettingsSection title="GitHub accounts">
        <SettingsRowGroup>
          <SettingsRow
            title={<Skeleton className="h-4 w-32" />}
            control={<Skeleton className="h-8 w-40" />}
          />
        </SettingsRowGroup>
      </SettingsSection>
    );
  }

  if (!enabled) {
    return (
      <SettingsSection title="GitHub accounts">
        <EmptyState
          icon={GitBranch}
          title="GitHub App not set up"
          description="This OpenPrime installation has no GitHub App. Environments push over SSH with a deploy key, set in each environment's Git section."
        />
      </SettingsSection>
    );
  }

  const addButton = (
    <Button onClick={addAccount} disabled={leaving}>
      <Plus aria-hidden />
      Add account
    </Button>
  );

  return (
    <SettingsSection
      title="GitHub accounts"
      description="OpenPrime creates repositories, pushes the generated code and runs deployments in these accounts."
      action={installations.length > 0 ? addButton : null}
    >
      {installOpened ? (
        <div role="status">
          <Callout
            title="GitHub opened in a new tab."
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={leaveFor(startConnect)}
                disabled={leaving}
              >
                {leaving ? <Spinner aria-hidden /> : <RefreshCw aria-hidden />}
                Refresh accounts
              </Button>
            }
          >
            Pick the account and its repositories there, then click Refresh
            accounts. It opens GitHub for a moment and brings you back here with
            the new account.
          </Callout>
        </div>
      ) : null}
      {disconnected ? (
        <p role="status" className="text-sm text-muted-foreground">
          Disconnected {disconnected.login}. The App is still installed there:{" "}
          {disconnected.settingsUrl ? (
            <a
              href={disconnected.settingsUrl}
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-2"
            >
              uninstall it on GitHub
            </a>
          ) : (
            "uninstall it on GitHub"
          )}
          .
        </p>
      ) : null}
      {actionError ? (
        <p role="alert" className="text-sm text-destructive">
          {actionError}
        </p>
      ) : null}
      {installations.length === 0 ? (
        <EmptyState
          icon={GitBranch}
          title="No GitHub account connected"
          description="Connect GitHub and choose which repositories OpenPrime may use. You come back here afterwards."
          action={
            <Button
              size="sm"
              onClick={leaveFor(startConnect)}
              disabled={leaving}
            >
              {leaving ? (
                <Spinner aria-hidden />
              ) : (
                <LogoTile {...gitLogo("git@github.com:")} size="xs" />
              )}
              Connect GitHub
            </Button>
          }
        />
      ) : (
        <SettingsRowGroup>
          {installations.map((installation) => (
            <SettingsRow
              key={installation.id}
              title={
                <span className="flex flex-wrap items-center gap-2">
                  <LogoTile {...gitLogo("git@github.com:")} size="xs" />
                  <span className="min-w-0 font-mono break-all">
                    {installation.accountLogin}
                  </span>
                  <Badge variant="tag">
                    {installation.accountType === "Organization"
                      ? "Organization"
                      : "Personal"}
                  </Badge>
                  {installation.revoked ? (
                    <Badge variant="attention">
                      <TriangleAlert aria-hidden />
                      Removed on GitHub
                    </Badge>
                  ) : null}
                </span>
              }
              description={
                installation.revoked
                  ? "The App was uninstalled or suspended on GitHub, so OpenPrime cannot use this account. Disconnect it, or add the account again."
                  : [
                      installation.repositorySelection === "all"
                        ? "All repositories"
                        : "Selected repositories",
                      installation.githubUserLogin
                        ? `connected by ${installation.githubUserLogin}`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(", ")
              }
              control={
                <div className="flex items-center gap-1">
                  {installation.settingsUrl && !installation.revoked ? (
                    <Button variant="secondary" size="sm" asChild>
                      <a
                        href={installation.settingsUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Manage ${installation.accountLogin} on GitHub`}
                      >
                        <ExternalLink aria-hidden />
                        Manage on GitHub
                      </a>
                    </Button>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="bg-destructive/10 text-foreground hover:bg-destructive/15 hover:text-foreground focus-visible:ring-destructive dark:bg-destructive/15 dark:hover:bg-destructive/25 [&_svg]:text-destructive"
                    aria-label={`Disconnect ${installation.accountLogin}`}
                    onClick={() => setToDisconnect(installation)}
                  >
                    <Unplug aria-hidden />
                    Disconnect
                  </Button>
                </div>
              }
            />
          ))}
        </SettingsRowGroup>
      )}
      <p className="text-xs text-muted-foreground">
        To change which repositories an account shares, use Manage on GitHub.
      </p>
      <ConfirmDestructiveDialog
        open={Boolean(toDisconnect)}
        onOpenChange={(open) => !open && setToDisconnect(null)}
        title={`Disconnect ${toDisconnect?.accountLogin ?? ""}?`}
        description={DISCONNECT_DESCRIPTION}
        confirmLabel="Disconnect"
        onConfirm={disconnect}
      />
    </SettingsSection>
  );
}
