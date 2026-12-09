import { useEffect, useId, useState } from "react";
import { useLocation } from "react-router";
import { gitLogo } from "../../../../config/logos";
import { LogoTile } from "@/components/shared/logo-tile";
import { SettingsRow } from "@/components/shared/settings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { serverMessage } from "@/lib/describe-error";
import {
  createRepository,
  githubStatus,
  listInstallations,
  listRepositories,
  sshAddress,
  startConnect,
} from "../../../../services/githubService";
import { FieldControl, invalidProps } from "./FieldControl";

const FULL_WIDTH_SELECT = "[&>[data-slot=native-select-wrapper]]:w-full";
const REPO_NAME = /^[A-Za-z0-9._-]{1,100}$/;

const repoKey = (repo) => `${repo.owner}/${repo.name}`;

/**
 * The repository of the wizard's Git section, through the OpenPrime GitHub
 * App: Connect GitHub, then pick a repository or create a new private one.
 * OpenPrime pushes with the App and sets the pipeline secrets and the Argo CD
 * key itself, so nothing else is asked for. `git` is newEnv.gitRepository;
 * `onPick` merges the picked repository into it. The setup guide rings
 * "wizard-repo": the Connect button, or the picker once connected. Editing,
 * there is no draft to bring the form back after GitHub: Connect says so.
 */
export default function GithubRepositoryField({
  git,
  onPick,
  error,
  isEditMode = false,
}) {
  const id = useId();
  const { pathname, search } = useLocation();
  const [enabled, setEnabled] = useState(null);
  const [installations, setInstallations] = useState(null);
  const [repositories, setRepositories] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState(null);
  const [connecting, setConnecting] = useState(false);

  useEffect(() => {
    let active = true;
    githubStatus()
      .then((on) => {
        if (!active) return null;
        setEnabled(on);
        return on ? listInstallations() : [];
      })
      .then((list) => active && list && setInstallations(list))
      .catch((err) => {
        if (!active) return;
        setEnabled((known) => known ?? false);
        setLoadError(serverMessage(err));
      });
    return () => {
      active = false;
    };
  }, []);

  // The connection in use: the picked repository's, else the only or first.
  const installation =
    installations?.find((i) => i.id === git?.installationId) ||
    installations?.[0] ||
    null;
  const installationId = installation?.id || null;

  // The repositories of the account in use. Switching accounts while a list
  // loads drops the old answer, so one account's repositories never show
  // under another.
  useEffect(() => {
    if (!installationId) return undefined;
    let active = true;
    setRepositories(null);
    setLoadError(null);
    listRepositories(installationId)
      .then((list) => active && setRepositories(list))
      .catch((err) => active && setLoadError(serverMessage(err)));
    return () => {
      active = false;
    };
  }, [installationId]);

  const pick = (repo, connection = installation) =>
    onPick({
      provider: "github-app",
      installationId: connection.id,
      owner: repo.owner,
      name: repo.name,
      url: sshAddress(repo.owner, repo.name),
    });

  const connect = async () => {
    setConnecting(true);
    try {
      // Back to this wizard; in create mode the draft brings back what was
      // filled in.
      await startConnect(`${pathname}${search}`);
    } catch (err) {
      setConnecting(false);
      setLoadError(serverMessage(err));
    }
  };

  const create = async () => {
    const name = newName.trim();
    if (!REPO_NAME.test(name) || name === "." || name === "..") {
      setCreateError("Use letters, digits, '.', '-' and '_' only.");
      return;
    }
    setCreating(true);
    setCreateError(null);
    try {
      const repo = await createRepository(installationId, name);
      setRepositories((list) => [repo, ...(list || [])]);
      setNewName("");
      pick(repo);
    } catch (err) {
      setCreateError(serverMessage(err));
    } finally {
      setCreating(false);
    }
  };

  if (enabled === null || (enabled && installations === null && !loadError)) {
    return (
      <SettingsRow
        title="Repository"
        control={<Skeleton className="h-8 w-full sm:w-72" />}
      />
    );
  }

  if (!enabled) {
    return (
      <SettingsRow
        title="Repository"
        description={
          loadError || "GitHub is not connected to this OpenPrime installation."
        }
        control={null}
      />
    );
  }

  if (!installation) {
    return (
      <SettingsRow
        title="Repository"
        description={
          isEditMode
            ? "Connect GitHub and choose which repositories OpenPrime may use. This leaves the page: save your other changes first."
            : "Connect GitHub and choose which repositories OpenPrime may use. You come back here afterwards."
        }
        control={
          <FieldControl id={`${id}-connect`} error={error || loadError}>
            <Button
              id={`${id}-connect`}
              variant="secondary"
              onClick={connect}
              disabled={connecting}
              data-guide="wizard-repo"
            >
              {connecting ? (
                <Spinner aria-hidden />
              ) : (
                <LogoTile {...gitLogo("git@github.com:")} size="xs" />
              )}
              Connect GitHub
            </Button>
          </FieldControl>
        }
      />
    );
  }

  // A repository whose connection is gone (removed, or revoked on GitHub):
  // not picked any more, so it is not saved with a connection that cannot
  // push.
  const staleConnection = Boolean(
    git?.provider === "github-app" &&
    git.installationId &&
    !installations.some((i) => i.id === git.installationId),
  );
  const picked = git?.name && !staleConnection ? repoKey(git) : "";
  const fieldError =
    error ||
    loadError ||
    (staleConnection
      ? `The GitHub connection of ${repoKey(git)} is gone. Pick the repository again.`
      : null);
  const choices = repositories || [];
  const pickedListed = choices.some((repo) => repoKey(repo) === picked);

  return (
    <>
      {installations.length > 1 && (
        <SettingsRow
          title="GitHub account"
          controlId={`${id}-account`}
          control={
            <div className={`w-full sm:w-72 ${FULL_WIDTH_SELECT}`}>
              <NativeSelect
                id={`${id}-account`}
                value={installationId}
                onChange={(e) =>
                  onPick({
                    provider: "github-app",
                    installationId: e.target.value,
                    owner: "",
                    name: "",
                    url: "",
                  })
                }
              >
                {installations.map((i) => (
                  <NativeSelectOption key={i.id} value={i.id}>
                    {i.accountLogin}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
          }
        />
      )}
      <SettingsRow
        title="Repository"
        controlId={`${id}-repo`}
        description="OpenPrime pushes here with the GitHub App and sets the pipeline's secrets and the read-only key Argo CD pulls with."
        control={
          <FieldControl id={`${id}-repo`} error={fieldError}>
            {repositories === null && !loadError ? (
              <Skeleton className="h-8 w-full" />
            ) : (
              <div className={FULL_WIDTH_SELECT} data-guide="wizard-repo">
                <NativeSelect
                  id={`${id}-repo`}
                  className="font-mono"
                  value={picked}
                  {...invalidProps(`${id}-repo`, fieldError)}
                  onChange={(e) => {
                    const repo = choices.find(
                      (r) => repoKey(r) === e.target.value,
                    );
                    if (repo) pick(repo);
                  }}
                >
                  <NativeSelectOption value="">
                    Pick a repository
                  </NativeSelectOption>
                  {picked && !pickedListed && (
                    <NativeSelectOption value={picked}>
                      {picked}
                    </NativeSelectOption>
                  )}
                  {choices.map((repo) => (
                    <NativeSelectOption
                      key={repoKey(repo)}
                      value={repoKey(repo)}
                    >
                      {repoKey(repo)}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
            )}
          </FieldControl>
        }
      />
      <SettingsRow
        title="New repository"
        controlId={`${id}-new`}
        description={`Creates an empty private repository in ${installation.accountLogin} and picks it.`}
        control={
          <FieldControl id={`${id}-new`} error={createError}>
            <div className="flex gap-2">
              <Input
                id={`${id}-new`}
                className="font-mono"
                placeholder="infra"
                value={newName}
                {...invalidProps(`${id}-new`, createError)}
                onChange={(e) => {
                  setNewName(e.target.value);
                  setCreateError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (newName.trim() && !creating) create();
                  }
                }}
              />
              <Button
                variant="secondary"
                onClick={create}
                disabled={!newName.trim() || creating}
              >
                {creating ? <Spinner aria-hidden /> : null}
                Create
              </Button>
            </div>
          </FieldControl>
        }
      />
    </>
  );
}
