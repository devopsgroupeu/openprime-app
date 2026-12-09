import { useId } from "react";
import {
  SettingsRow,
  SettingsRowGroup,
  SettingsSection,
} from "@/components/shared/settings";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import GitFlow from "./GitFlow";
import GithubRepositoryField from "./GithubRepositoryField";

// Git repository section of the wizard's Basics step. Presentational: env
// state is owned by the parent BasicConfigStep; `urlError` is the delivery
// gap of no repository while the section is on (shown, never blocking). The
// repository comes from the OpenPrime GitHub App, which also pushes, so there
// is no address or deploy key to enter.
const GitRepositorySection = ({
  newEnv,
  setNewEnv,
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
            url={git.url || "git@github.com:"}
            argoCd={Boolean(newEnv.services?.eks?.enabled)}
          />
          <SettingsRowGroup>
            <GithubRepositoryField
              git={git}
              onPick={setGit}
              error={urlError}
              isEditMode={isEditMode}
            />
            <SettingsRow
              title="Branch or revision"
              controlId={`${id}-branch`}
              description="Where OpenPrime pushes and what Argo CD tracks, e.g. main."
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
          </SettingsRowGroup>
        </>
      )}
    </SettingsSection>
  );
};

export default GitRepositorySection;
