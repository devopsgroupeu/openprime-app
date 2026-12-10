// Repository addresses as people paste them, and the GitHub and GitLab pages
// that take a deploy key and the pipeline's secrets. Used by the setup guide and the wizard.

// The push needs the SSH address (git@host:owner/repo.git). People paste what
// they have, most often the web address from the browser's address bar, so a
// web address is turned into the SSH one. Null when it is not a repository
// address at all.
export const normalizeRepoAddress = (input = "") => {
  const value = String(input).trim();
  if (/^git@[\w.-]+:[\w.-]+(\/[\w.-]+)+$/.test(value)) return value;
  if (/^ssh:\/\/[\w.-]+@[\w.-]+(:\d+)?(\/[\w.-]+){2,}$/.test(value)) {
    return value;
  }
  const web = value.match(
    /^(?:https?:\/\/)?((?:[\w-]+\.)+[a-z]{2,})\/([\w.-]+(?:\/[\w.-]+)+?)(?:\.git)?\/?$/i,
  );
  if (!web) return null;
  const [, host, path] = web;
  // On GitHub a repository is always owner/name; anything after it is a page
  // inside the repository (/tree/main, /settings). GitLab nests groups.
  const repoPath =
    host.toLowerCase() === "github.com"
      ? path
          .split("/")
          .slice(0, 2)
          .join("/")
          .replace(/\.git$/, "")
      : path;
  return repoPath.includes("/") ? `git@${host}:${repoPath}.git` : null;
};

// The GitHub pages a new user is sent to, for a github.com address in any form
// the wizard accepts (git@github.com:o/r.git, ssh://git@github.com/o/r,
// https://github.com/o/r). Null for other hosts: there is no address to build.
// The workflow file is the one the templates generate
// (templates/.github/workflows/terraform-deploy.yml).
export const githubPages = (repoUrl = "") => {
  const match = String(repoUrl)
    .trim()
    .match(
      /^(?:https:\/\/|ssh:\/\/)?(?:git@)?github\.com[:/]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i,
    );
  if (!match) return null;
  const [, owner, repo] = match;
  const base = `https://github.com/${owner}/${repo}`;
  return {
    name: `${owner}/${repo}`,
    deployKeysNew: `${base}/settings/keys/new`,
    secretsNew: `${base}/settings/secrets/actions/new`,
    workflow: `${base}/actions/workflows/terraform-deploy.yml`,
    issues: `${base}/issues`,
  };
};

// The GitLab pages of a repository, on gitlab.com or a self-hosted GitLab
// (recognised, as for its logo, by "gitlab" in the host name). GitLab nests
// groups, so the path is everything after the host. The pipeline is the
// generated templates/.gitlab-ci.yml.
export const gitlabPages = (repoUrl = "") => {
  const value = String(repoUrl)
    .trim()
    .replace(/\/$/, "")
    .replace(/\.git$/i, "");
  const match =
    value.match(/^git@([\w.-]+):([\w.-]+(?:\/[\w.-]+)+)$/) ||
    value.match(
      /^ssh:\/\/[\w.-]+@([\w.-]+)(?::\d+)?\/([\w.-]+(?:\/[\w.-]+)+)$/,
    ) ||
    value.match(/^https:\/\/([\w.-]+)\/([\w.-]+(?:\/[\w.-]+)+)$/);
  if (!match || !/gitlab/i.test(match[1])) return null;
  const [, host, path] = match;
  const base = `https://${host}/${path}`;
  return {
    name: path,
    deployKeys: `${base}/-/settings/repository#js-deploy-keys-settings`,
    variables: `${base}/-/settings/ci_cd#js-cicd-variables-settings`,
    jobToken: `${base}/-/settings/ci_cd#js-token-access`,
    pipelines: `${base}/-/pipelines`,
  };
};

// The page where a deploy key is added, with the label the guide shows.
export const deployKeysLink = (repoUrl = "") => {
  const github = githubPages(repoUrl);
  if (github) {
    return {
      href: github.deployKeysNew,
      label: `Open deploy keys for ${github.name}`,
    };
  }
  const gitlab = gitlabPages(repoUrl);
  return gitlab
    ? { href: gitlab.deployKeys, label: `Open deploy keys for ${gitlab.name}` }
    : null;
};
