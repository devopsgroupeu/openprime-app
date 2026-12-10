import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { MemoryRouter } from "react-router";
import { http, HttpResponse } from "msw";
import { server } from "../../../../mocks/server";
import GitRepositorySection from "../basic-config/GitRepositorySection";
import { ToastProvider } from "../../../../contexts/ToastContext";
import { TooltipProvider } from "@/components/ui/tooltip";

// Review of #131 (2026-12-10): without a GitHub App (app.openprime.io before
// the App is registered, the self-hosted Compose stack and chart) or on
// GitLab, the wizard had no way to set a repository. The SSH field from
// before the App is the fallback, and a choice next to the App.

const sshKeys = {
  mode: "manual",
  status: "idle",
  pair: null,
  error: "",
  isSelected: false,
  setMode: vi.fn(),
  setManualKey: vi.fn(),
  generate: vi.fn(),
  useGeneratedKey: vi.fn(),
};

let latest;
function Harness({ initial }) {
  const [newEnv, setNewEnv] = useState(initial);
  latest = newEnv;
  return (
    <MemoryRouter>
      <TooltipProvider>
        <ToastProvider>
          <GitRepositorySection
            newEnv={newEnv}
            setNewEnv={setNewEnv}
            sshKeys={sshKeys}
          />
        </ToastProvider>
      </TooltipProvider>
    </MemoryRouter>
  );
}

const withRepo = (gitRepository) => ({
  services: {},
  gitRepository: { enabled: true, branch: "main", ...gitRepository },
});

const appOff = () =>
  server.use(
    http.get("*/github/status", () => HttpResponse.json({ enabled: false })),
  );

describe("GitRepositorySection without a GitHub App", () => {
  it("asks for the SSH address and a deploy key", async () => {
    appOff();
    render(<Harness initial={withRepo({ url: "" })} />);

    const url = await screen.findByLabelText("Repository URL");
    fireEvent.change(url, {
      target: { value: "git@gitlab.com:acme/infra.git" },
    });
    expect(latest.gitRepository.url).toBe("git@gitlab.com:acme/infra.git");
    expect(screen.getByText("Deploy key")).toBeInTheDocument();
    expect(screen.queryByLabelText("Connect with")).toBeNull();
    expect(screen.queryByRole("button", { name: /Connect GitHub/ })).toBeNull();
  });
});

describe("GitRepositorySection with a GitHub App", () => {
  it("offers the App for a new repository, and SSH instead", async () => {
    render(<Harness initial={withRepo({})} />);

    const mode = await screen.findByLabelText("Connect with");
    expect(mode).toHaveValue("app");
    expect(screen.queryByLabelText("Repository URL")).toBeNull();

    fireEvent.change(mode, { target: { value: "ssh" } });
    expect(await screen.findByLabelText("Repository URL")).toHaveValue("");
    expect(latest.gitRepository).not.toHaveProperty("provider", "github-app");
  });

  // Review of #103 (2026-12-10): copying the AWS key into the repository
  // happened silently.
  it("says the AWS key goes into the repository's secrets", async () => {
    render(<Harness initial={withRepo({})} />);

    const mode = await screen.findByLabelText("Connect with");
    expect(
      screen.getByText(
        /OpenPrime puts the access key of this environment's AWS account/,
      ),
    ).toHaveTextContent("AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY");
    fireEvent.change(mode, { target: { value: "ssh" } });
    expect(screen.queryByText(/OpenPrime puts the access key/)).toBeNull();
  });

  it("keeps an environment's SSH repository on SSH", async () => {
    render(
      <Harness
        initial={withRepo({
          url: "git@github.com:acme/infra.git",
          sshKeyConfigured: true,
        })}
      />,
    );

    expect(screen.getByLabelText("Repository URL")).toHaveValue(
      "git@github.com:acme/infra.git",
    );
    await waitFor(() =>
      expect(screen.getByLabelText("Connect with")).toHaveValue("ssh"),
    );
  });

  it("drops the App's repository when switched to SSH", async () => {
    render(
      <Harness
        initial={withRepo({
          provider: "github-app",
          installationId: "inst-1",
          owner: "acme",
          name: "infra",
          url: "git@github.com:acme/infra.git",
        })}
      />,
    );

    fireEvent.change(await screen.findByLabelText("Connect with"), {
      target: { value: "ssh" },
    });
    expect(latest.gitRepository).toMatchObject({ url: "", branch: "main" });
    expect(latest.gitRepository.provider).toBeUndefined();
    expect(latest.gitRepository.installationId).toBeUndefined();
  });
});
