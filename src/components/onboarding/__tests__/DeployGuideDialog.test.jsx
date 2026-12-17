import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { vi } from "vitest";
import DeployGuideDialog from "../DeployGuideDialog";
import { generateSshKeyPair } from "../../../utils/sshKeyPair";
import { ToastProvider } from "../../../contexts/ToastContext";
import { TooltipProvider } from "@/components/ui/tooltip";

vi.mock("../../../utils/sshKeyPair", () => ({ generateSshKeyPair: vi.fn() }));

const REPO = "git@github.com:acme/infra.git";
const LINE =
  "openprime:123456789012:AKIAIOSFODNN7EXAMPLE:wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY";

let clipboard;
beforeEach(() => {
  clipboard = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: clipboard },
    configurable: true,
  });
});

// The copy buttons carry tooltips; a failed copy toasts. As a wrapper, the
// providers stay around on rerender.
const Providers = ({ children }) => (
  <ToastProvider>
    <TooltipProvider>{children}</TooltipProvider>
  </ToastProvider>
);

const renderDialog = (props = {}) =>
  render(
    <DeployGuideDialog
      isOpen
      repoUrl={REPO}
      onClose={vi.fn()}
      onDone={vi.fn()}
      {...props}
    />,
    { wrapper: Providers },
  );

const link = (name) => screen.getByRole("link", { name });

describe("DeployGuideDialog", () => {
  it("links every GitHub page the deployment needs, for this repository", () => {
    renderDialog();

    expect(link(/Open New secret/)).toHaveAttribute(
      "href",
      "https://github.com/acme/infra/settings/secrets/actions/new",
    );
    expect(link(/Open Terraform Deployment/)).toHaveAttribute(
      "href",
      "https://github.com/acme/infra/actions/workflows/terraform-deploy.yml",
    );
    expect(link(/Open issues/)).toHaveAttribute(
      "href",
      "https://github.com/acme/infra/issues",
    );
  });

  it("splits the line from step 1 into the two AWS secrets", async () => {
    renderDialog();
    const copySecret = screen.getByRole("button", {
      name: "Copy the secret for AWS_SECRET_ACCESS_KEY",
    });
    expect(copySecret).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/Paste the line the AWS command/), {
      target: { value: LINE },
    });

    expect(screen.getByText("AKIAIOSFODNN7EXAMPLE")).toBeInTheDocument();
    // The secret itself is never shown, only copied.
    expect(
      screen.queryByText("wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"),
    ).not.toBeInTheDocument();
    fireEvent.click(copySecret);
    await waitFor(() =>
      expect(clipboard).toHaveBeenCalledWith(
        "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
      ),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Copy the name AWS_ACCESS_KEY_ID" }),
    );
    await waitFor(() =>
      expect(clipboard).toHaveBeenCalledWith("AWS_ACCESS_KEY_ID"),
    );
  });

  it("fills in the AWS key remembered from step 1, and takes another line instead", async () => {
    renderDialog({
      rememberedAwsKey: {
        accessKey: "AKIAREMEMBERED00001",
        secretKey: "remembered-secret",
      },
    });

    expect(
      screen.queryByLabelText(/Paste the line the AWS command/),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/The AWS key from step 1 is filled in below/),
    ).toBeInTheDocument();
    expect(screen.getByText("AKIAREMEMBERED00001")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", {
        name: "Copy the secret for AWS_SECRET_ACCESS_KEY",
      }),
    );
    await waitFor(() =>
      expect(clipboard).toHaveBeenCalledWith("remembered-secret"),
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Paste a different line" }),
    );
    fireEvent.change(screen.getByLabelText(/Paste the line the AWS command/), {
      target: { value: LINE },
    });
    expect(screen.getByText("AKIAIOSFODNN7EXAMPLE")).toBeInTheDocument();
  });

  it("says when the pasted text is not the line", () => {
    renderDialog();
    fireEvent.change(screen.getByLabelText(/Paste the line the AWS command/), {
      target: { value: "AKIAIOSFODNN7EXAMPLE" },
    });

    const error = screen.getByRole("alert");
    expect(error).toHaveTextContent(/That is not the line the command prints/);
    const field = screen.getByLabelText(/Paste the line the AWS command/);
    expect(field).toHaveAttribute("aria-invalid", "true");
    expect(field).toHaveAccessibleDescription(error.textContent);
  });

  it("creates the read-only Argo CD key and fills its secret", async () => {
    generateSshKeyPair.mockResolvedValue({
      privateKey: "argocd-private-key",
      publicKey: "ssh-rsa argocd-public-key openprime-deploy",
    });
    renderDialog();

    fireEvent.click(
      screen.getByRole("button", { name: "Create the Argo CD key" }),
    );

    expect(
      await screen.findByText("ssh-rsa argocd-public-key openprime-deploy"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Leave Allow write access unticked."),
    ).toBeVisible();
    expect(link(/Open deploy keys/)).toHaveAttribute(
      "href",
      "https://github.com/acme/infra/settings/keys/new",
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: "Copy the secret for TF_VAR_GIT_REPO_SSH_KEY",
      }),
    );
    await waitFor(() =>
      expect(clipboard).toHaveBeenCalledWith("argocd-private-key"),
    );
  });

  it("asks for two approvals and copies the word", async () => {
    renderDialog();

    expect(
      screen.getByText("Approve Terraform apply (AWS)"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Approve Terraform apply (Kubernetes)"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Copy approve" }));
    await waitFor(() => expect(clipboard).toHaveBeenCalledWith("approve"));
  });

  // Found in review 2026-12-09: on a GitHub App repository OpenPrime sets the
  // Argo CD key and the secrets when it pushes. Following the manual parts
  // added a second key and overwrote the secrets OpenPrime had set.
  it("only starts and approves on a repository OpenPrime manages", () => {
    renderDialog({ managed: true });

    expect(
      screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent),
    ).toEqual(["1. Start the pipeline", "2. Approve it, twice"]);
    expect(screen.getByText(/OpenPrime set its secrets/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Open New secret/ })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Create the Argo CD key" }),
    ).toBeNull();
    expect(screen.queryByLabelText(/Paste the line/)).toBeNull();
    expect(link(/Open Terraform Deployment/)).toHaveAttribute(
      "href",
      "https://github.com/acme/infra/actions/workflows/terraform-deploy.yml",
    );
  });

  // GitLab's pipeline (templates/.gitlab-ci.yml) reads CI/CD variables,
  // pushes back with the job token and stops at three manual jobs.
  describe("on GitLab", () => {
    const GITLAB = "git@gitlab.com:acme/platform/infra.git";
    const base = "https://gitlab.com/acme/platform/infra";

    it("links GitLab's pages and walks the manual jobs", () => {
      renderDialog({ repoUrl: GITLAB, host: "gitlab" });

      expect(
        screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent),
      ).toEqual([
        "1. Let Argo CD read your repository",
        "2. Give the pipeline its three variables",
        "3. Start the pipeline",
        "4. Run the three manual jobs",
      ]);
      expect(link(/Open CI\/CD variables/)).toHaveAttribute(
        "href",
        `${base}/-/settings/ci_cd#js-cicd-variables-settings`,
      );
      expect(link(/Open job token permissions/)).toHaveAttribute(
        "href",
        `${base}/-/settings/ci_cd#js-token-access`,
      );
      expect(link(/Open pipelines/)).toHaveAttribute(
        "href",
        `${base}/-/pipelines`,
      );
      expect(screen.getByText(/protected by default/)).toBeInTheDocument();
      for (const job of ["apply:aws", "plan:k8s", "apply:k8s"]) {
        expect(screen.getByText(job)).toBeInTheDocument();
      }
      expect(screen.queryByRole("link", { name: /Open issues/ })).toBeNull();
      expect(
        screen.getByRole("button", { name: "All three run, done" }),
      ).toBeInTheDocument();
    });

    it("names the Argo CD variable in the case Terraform reads", () => {
      renderDialog({ repoUrl: GITLAB, host: "gitlab" });

      expect(screen.getByText("TF_VAR_git_repo_ssh_key")).toBeInTheDocument();
      expect(screen.queryByText("TF_VAR_GIT_REPO_SSH_KEY")).toBeNull();
    });

    it("leads the Argo CD key to GitLab's deploy keys, read only", async () => {
      generateSshKeyPair.mockResolvedValue({
        publicKey: "ssh-ed25519 AAAA argocd",
        privateKey: "argocd-private-key",
      });
      renderDialog({ repoUrl: GITLAB, host: "gitlab" });

      fireEvent.click(
        screen.getByRole("button", { name: "Create the Argo CD key" }),
      );
      expect(
        await screen.findByRole("link", { name: /Open deploy keys/ }),
      ).toHaveAttribute(
        "href",
        `${base}/-/settings/repository#js-deploy-keys-settings`,
      );
      expect(
        screen.getByText(/Leave Grant write permissions to this key unticked/),
      ).toBeInTheDocument();
    });
  });

  it("has no links for a repository on another Git host", () => {
    renderDialog({ repoUrl: "git@git.acme.io:acme/infra.git" });

    expect(screen.getByText(/not on GitHub or GitLab/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Open New secret/ })).toBeNull();
  });

  it("forgets the pasted line once closed", () => {
    const { rerender } = renderDialog();
    fireEvent.change(screen.getByLabelText(/Paste the line the AWS command/), {
      target: { value: LINE },
    });

    const props = { repoUrl: REPO, onClose: vi.fn(), onDone: vi.fn() };
    rerender(<DeployGuideDialog isOpen={false} {...props} />);
    rerender(<DeployGuideDialog isOpen {...props} />);

    expect(screen.getByLabelText(/Paste the line the AWS command/)).toHaveValue(
      "",
    );
  });
});
