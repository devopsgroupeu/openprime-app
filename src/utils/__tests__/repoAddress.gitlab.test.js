import { deployKeysLink, gitlabPages } from "../repoAddress";

// GitLab users set up the repository and its pipeline by hand: every page
// they need is linked, for every address form the wizard accepts.
describe("gitlabPages", () => {
  const base = "https://gitlab.com/acme/platform/infra";

  it.each([
    "git@gitlab.com:acme/platform/infra.git",
    "ssh://git@gitlab.com/acme/platform/infra.git",
    "ssh://git@gitlab.com:2222/acme/platform/infra.git",
    "https://gitlab.com/acme/platform/infra",
    "https://gitlab.com/acme/platform/infra.git",
  ])("builds the pages of %s, groups included", (url) => {
    expect(gitlabPages(url)).toEqual({
      name: "acme/platform/infra",
      deployKeys: `${base}/-/settings/repository#js-deploy-keys-settings`,
      variables: `${base}/-/settings/ci_cd#js-cicd-variables-settings`,
      jobToken: `${base}/-/settings/ci_cd#js-token-access`,
      pipelines: `${base}/-/pipelines`,
    });
  });

  it("knows a self-hosted GitLab by its host name", () => {
    expect(gitlabPages("git@gitlab.acme.io:ops/infra.git")?.pipelines).toBe(
      "https://gitlab.acme.io/ops/infra/-/pipelines",
    );
  });

  it("has nothing for another host or a bare name", () => {
    expect(gitlabPages("git@github.com:acme/infra.git")).toBeNull();
    expect(gitlabPages("git@git.acme.io:acme/infra.git")).toBeNull();
    expect(gitlabPages("git@gitlab.com:infra.git")).toBeNull();
    expect(gitlabPages("")).toBeNull();
  });
});

describe("deployKeysLink", () => {
  it("leads a GitLab repository to its deploy keys", () => {
    expect(deployKeysLink("git@gitlab.com:acme/infra.git")).toEqual({
      href: "https://gitlab.com/acme/infra/-/settings/repository#js-deploy-keys-settings",
      label: "Open deploy keys for acme/infra",
    });
  });

  it("still leads a GitHub repository to GitHub's page", () => {
    expect(deployKeysLink("git@github.com:acme/infra.git")?.href).toBe(
      "https://github.com/acme/infra/settings/keys/new",
    );
  });
});
