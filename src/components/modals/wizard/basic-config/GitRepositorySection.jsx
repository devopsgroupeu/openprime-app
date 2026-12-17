import { useEffect, useId, useState } from "react";
import { ChevronRight } from "lucide-react";
import { gitHost, gitLogo, gitProviderOf } from "../../../../config/logos";
import { githubStatus } from "../../../../services/githubService";
import { useOnboarding } from "../../../../contexts/OnboardingContext";
import { Callout } from "@/components/shared/callout";
import { LogoTile } from "@/components/shared/logo-tile";
import {
  SettingsRow,
  SettingsRowGroup,
  SettingsSection,
} from "@/components/shared/settings";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { FieldControl, invalidProps } from "./FieldControl";
import GitFlow from "./GitFlow";
import GithubRepositoryField from "./GithubRepositoryField";
import SshKeyTabs from "./SshKeyTabs";

const Code = ({ children }) => (
  <code className="rounded-sm bg-muted px-1 py-0.5 font-mono text-xs">
    {children}
  </code>
);

// The repository secrets the generated pipeline reads, closed by default.
function CiRequirements({ isGitLab, isGitLabCom }) {
  return (
    <Collapsible>
      <CollapsibleTrigger className="group flex w-full items-center gap-2 p-3.5 text-left text-sm font-medium outline-none transition-[background-color] duration-(--dur-fast) hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
        <ChevronRight
          aria-hidden
          className="size-4 text-muted-foreground transition-transform duration-(--dur-fast) group-data-[state=open]:rotate-90"
        />
        What your CI needs
      </CollapsibleTrigger>
      <CollapsibleContent className="flex flex-col gap-4 px-3.5 pb-3.5 pl-9.5 text-sm">
        <p className="text-muted-foreground">
          The generated pipeline deploys with these secrets. Add them to your
          repository&apos;s CI/CD variables.
        </p>
        <dl className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <dt>
              <Code>AWS_ACCESS_KEY_ID</Code> and{" "}
              <Code>AWS_SECRET_ACCESS_KEY</Code>
            </dt>
            <dd className="text-muted-foreground">
              IAM credentials with the permissions to provision and manage the
              resources.
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt>
              <Code>TF_VAR_git_repo_ssh_key</Code>
            </dt>
            <dd className="text-muted-foreground">
              The private key of a second, read-only deploy key that Argo CD
              uses to pull this repository. Do not reuse the key above: it can
              push. Create one with{" "}
              <Code>
                ssh-keygen -t ed25519 -N &quot;&quot; -f argocd-deploy-key
              </Code>{" "}
              and add argocd-deploy-key.pub as a deploy key without write
              access.
            </dd>
          </div>
        </dl>
        {isGitLab && (
          <div className="flex flex-col gap-1">
            <p className="font-medium">On GitLab</p>
            <p className="text-muted-foreground">
              CI/CD variables are protected by default, so they only reach
              protected branches. Protect the branch you deploy from (Settings
              &gt; Repository &gt; Protected branches), or clear &quot;Protect
              variable&quot; on these variables.
            </p>
            {isGitLabCom && (
              <p className="text-muted-foreground">
                New gitlab.com accounts must verify their identity (phone or
                card) before GitLab runs any pipeline. Until then the first
                pipeline shows as failed with 0 jobs.
              </p>
            )}
          </div>
        )}
        <p className="text-muted-foreground">
          Store them as encrypted secrets, for example GitHub Actions secrets.
          Never log them or commit them to the repository.
        </p>
      </CollapsibleContent>
    </Collapsible>
  );
}

// What the user types in for an SSH repository, cleared when it moves to the
// GitHub App and back, so neither carries the other's fields to the backend.
const APP_FIELDS = {
  provider: undefined,
  installationId: undefined,
  owner: undefined,
  name: undefined,
};

// Git repository section of the wizard's Basics step. Presentational: env
// state is owned by the parent BasicConfigStep; `urlError` is the delivery
// gap of no repository while the section is on (shown, never blocking).
//
// Two ways to a repository. With the OpenPrime GitHub App configured on this
// installation, the user connects GitHub and picks or creates a repository;
// OpenPrime pushes with the App and sets the keys and secrets. Without the
// App (self-hosted installs), on GitLab or another Git host, and for an
// environment that already uses one, the SSH address and a deploy key, as
// before the App. `sshKeys` is the useSshKeyGeneration controller.
const GitRepositorySection = ({
  newEnv,
  setNewEnv,
  sshKeys,
  urlError,
  isEditMode = false,
}) => {
  const id = useId();
  const git = newEnv.gitRepository;
  const setGit = (changes) =>
    setNewEnv((prev) => ({
      ...prev,
      gitRepository: { ...prev.gitRepository, ...changes },
    }));

  // Whether this OpenPrime has a GitHub App: null until known.
  const [appEnabled, setAppEnabled] = useState(null);
  useEffect(() => {
    let active = true;
    githubStatus()
      .then((on) => active && setAppEnabled(on))
      .catch(() => active && setAppEnabled(false));
    return () => {
      active = false;
    };
  }, []);

  const sshRepository =
    Boolean(git?.url?.trim()) && git?.provider !== "github-app";
  const [chosen, setChosen] = useState(null);
  // Chosen in the setup guide's step 2 for GitLab or another Git host.
  const preferSsh = Boolean(useOnboarding()?.sshRepository);
  // An SSH repository shows at once; otherwise wait to know about the App.
  let mode = null;
  if (appEnabled) {
    mode = chosen || (sshRepository || preferSsh ? "ssh" : "app");
  } else if (appEnabled === false || sshRepository) mode = "ssh";

  const choose = (next) => {
    if (next === mode) return;
    setChosen(next);
    setGit(
      next === "ssh"
        ? { ...APP_FIELDS, url: "", sshKey: "" }
        : { url: "", sshKey: "" },
    );
  };

  // The rule that picks the logo; self-hosted GitLab is recognised only by
  // "gitlab" in its host name.
  const isGitLab = gitProviderOf(git?.url) === "gitlab";
  const isGitLabCom = gitHost(git?.url) === "gitlab.com";

  const branchRow = (
    <SettingsRow
      title="Branch or revision"
      controlId={`${id}-branch`}
      description={
        mode === "app"
          ? "Where OpenPrime pushes and what Argo CD tracks, e.g. main."
          : "What Argo CD tracks, e.g. main, HEAD or v1.2.0."
      }
      control={
        <Input
          id={`${id}-branch`}
          className="font-mono sm:w-72"
          placeholder="main"
          value={git?.branch || ""}
          onChange={(e) => setGit({ branch: e.target.value })}
        />
      }
    />
  );

  return (
    <SettingsSection
      title="Git repository"
      description="Needed for Push to git and for Helm charts (Argo CD pulls from it)."
      action={
        <Switch
          aria-label="Push to a git repository"
          checked={git?.enabled || false}
          onCheckedChange={(checked) =>
            setGit({ enabled: checked, branch: git?.branch || "main" })
          }
        />
      }
    >
      {git?.enabled && (
        <>
          <GitFlow
            url={git.url || (mode === "app" ? "git@github.com:" : "")}
            argoCd={Boolean(newEnv.services?.eks?.enabled)}
          />
          <SettingsRowGroup>
            {appEnabled && (
              <SettingsRow
                title="Connect with"
                controlId={`${id}-mode`}
                description="GitHub through the OpenPrime GitHub App, or any Git host with an SSH deploy key."
                control={
                  <div className="w-full sm:w-72 [&>[data-slot=native-select-wrapper]]:w-full">
                    <NativeSelect
                      id={`${id}-mode`}
                      value={mode}
                      onChange={(e) => choose(e.target.value)}
                    >
                      <NativeSelectOption value="app">
                        GitHub App
                      </NativeSelectOption>
                      <NativeSelectOption value="ssh">
                        SSH deploy key
                      </NativeSelectOption>
                    </NativeSelect>
                  </div>
                }
              />
            )}
            {mode === null && (
              <SettingsRow
                title="Repository"
                control={<Skeleton className="h-8 w-full sm:w-72" />}
              />
            )}
            {mode === "app" && (
              <>
                <GithubRepositoryField
                  git={git}
                  onPick={setGit}
                  error={urlError}
                  isEditMode={isEditMode}
                />
                {branchRow}
              </>
            )}
            {mode === "ssh" && (
              <>
                <SettingsRow
                  title="Repository URL"
                  controlId={`${id}-url`}
                  description="The SSH URL OpenPrime pushes to."
                  control={
                    <FieldControl id={`${id}-url`} error={urlError}>
                      {/* The provider's logo once the host is GitHub or
                          GitLab. The setup guide rings the whole field. */}
                      <InputGroup data-guide="wizard-repo">
                        <InputGroupAddon>
                          <LogoTile {...gitLogo(git?.url)} size="xs" />
                        </InputGroupAddon>
                        <InputGroupInput
                          id={`${id}-url`}
                          className="font-mono"
                          placeholder="git@github.com:org/repo.git"
                          value={git?.url || ""}
                          {...invalidProps(`${id}-url`, urlError)}
                          onChange={(e) => setGit({ url: e.target.value })}
                        />
                      </InputGroup>
                    </FieldControl>
                  }
                />
                {branchRow}
                <SettingsRow
                  fullWidth
                  title="Deploy key"
                  description="OpenPrime pushes with this SSH key, so it needs write access."
                  control={
                    <div className="w-full">
                      <SshKeyTabs sshKeys={sshKeys} gitRepository={git} />
                    </div>
                  }
                />
                <CiRequirements isGitLab={isGitLab} isGitLabCom={isGitLabCom} />
              </>
            )}
          </SettingsRowGroup>
          {/* The push sets the pipeline's secrets itself (the backend's
              githubDeliveryService): say whose key goes there. */}
          {mode === "app" && (
            <Callout variant="info">
              On every push, OpenPrime puts the access key of this
              environment&apos;s AWS account into the repository&apos;s Actions
              secrets (AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY), so the
              pipeline can build in AWS. Anyone who can change this
              repository&apos;s workflows can use that key.
            </Callout>
          )}
        </>
      )}
    </SettingsSection>
  );
};

export default GitRepositorySection;
