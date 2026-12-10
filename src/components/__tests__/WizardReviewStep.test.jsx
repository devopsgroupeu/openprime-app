import { render, screen, fireEvent } from "@testing-library/react";
import { vi } from "vitest";
import WizardReviewStep from "../WizardReviewStep";
import { basicFieldErrors } from "../wizard-page/basicErrors";

const baseEnv = {
  name: "demo",
  globalPrefix: "demo-",
  provider: "aws",
  region: "eu-west-1",
  services: {},
};

// Review gets the Basics problems from the wizard, which builds them with
// basicFieldErrors.
const renderStep = (env) =>
  render(
    <WizardReviewStep
      newEnv={env}
      onEditStep={() => {}}
      problems={basicFieldErrors(env, [])}
    />,
  );

const CONSEQUENCE_NO_REPO =
  "Push to git and Helm charts stay unavailable until you switch git on and add a repository.";
const CONSEQUENCE_NO_KEY =
  "Push to git stays unavailable until you add a deploy key.";

// Creating with incomplete delivery is allowed, so Review says what will not
// work yet instead of a rule.
describe("WizardReviewStep readiness gates", () => {
  it("warns when Kubernetes/Helm charts are enabled without a Git repository URL", () => {
    renderStep({
      ...baseEnv,
      services: {
        eks: {
          enabled: true,
          helmCharts: {
            certManager: { enabled: true },
          },
        },
      },
      gitRepository: { enabled: false },
    });

    expect(screen.getByText(CONSEQUENCE_NO_REPO)).toBeInTheDocument();
    expect(screen.getByText("Delivery is incomplete.")).toBeInTheDocument();
  });

  // The GitHub App pushes: a picked repository needs no deploy key.
  it("asks for no deploy key once a repository is picked", () => {
    renderStep({
      ...baseEnv,
      gitRepository: {
        enabled: true,
        provider: "github-app",
        installationId: "inst-mock-1",
        owner: "openprime",
        name: "demo-infra",
        url: "git@github.com:openprime/demo-infra.git",
        branch: "main",
      },
    });

    expect(screen.queryByText(CONSEQUENCE_NO_KEY)).not.toBeInTheDocument();
    expect(screen.queryByText("Deploy key")).toBeNull();
  });

  // Switching git off keeps its fields; the repository is what is missing.
  it("asks for no deploy key while git is switched off", () => {
    renderStep({
      ...baseEnv,
      services: { eks: { enabled: true } },
      gitRepository: {
        enabled: false,
        url: "git@github.com:openprime/demo-infra.git",
        branch: "main",
        sshKey: "",
      },
    });

    expect(screen.queryByText(CONSEQUENCE_NO_KEY)).not.toBeInTheDocument();
    expect(screen.getByText(CONSEQUENCE_NO_REPO)).toBeInTheDocument();
    // Switched off, the repository is not used: Delivery does not list it.
    expect(
      screen.queryByText("git@github.com:openprime/demo-infra.git"),
    ).toBeNull();
    expect(screen.queryByText("Branch or revision")).toBeNull();
    expect(screen.queryByText("Deploy key")).toBeNull();
  });

  // As on main, a switched-on section with its required field empty does
  // not block: Review warns about it, Basics is not in error.
  it("warns when Terraform backend is enabled without an S3 bucket name", () => {
    renderStep({
      ...baseEnv,
      terraformBackend: {
        enabled: true,
        bucketName: "",
      },
    });

    expect(
      screen.getByText("Delivery is incomplete.").parentElement,
    ).toHaveTextContent(
      "The state backend stays incomplete until you add a bucket or switch it off.",
    );
    expect(screen.queryByText("Basics needs attention.")).toBeNull();
  });

  it("warns when a switched-on git repository has no URL", () => {
    renderStep({
      ...baseEnv,
      services: { eks: { enabled: true } },
      gitRepository: { enabled: true, url: "", branch: "main" },
    });

    expect(
      screen.getByText("Delivery is incomplete.").parentElement,
    ).toHaveTextContent(
      "Push to git and Helm charts stay unavailable until you add a repository.",
    );
    expect(screen.queryByText("Basics needs attention.")).toBeNull();
    expect(document.querySelectorAll('[data-slot="callout"]')).toHaveLength(1);
  });

  it("shows no warnings when all required fields are coherent", () => {
    renderStep({
      ...baseEnv,
      services: {
        eks: {
          enabled: true,
          helmCharts: {
            certManager: { enabled: true },
          },
        },
      },
      gitRepository: {
        enabled: true,
        url: "git@github.com:openprime/demo-infra.git",
        branch: "main",
        sshKey:
          "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIDEMOkeyForOpenPrimeDemoEnvironmentNotARealKey deploy@openprime",
      },
      terraformBackend: {
        enabled: true,
        bucketName: "demo-tf-state",
      },
    });

    expect(screen.queryByText(CONSEQUENCE_NO_REPO)).not.toBeInTheDocument();
    expect(screen.queryByText(CONSEQUENCE_NO_KEY)).not.toBeInTheDocument();
    expect(screen.queryByText("Delivery is incomplete.")).toBeNull();
    expect(
      screen.queryByText("Basics needs attention."),
    ).not.toBeInTheDocument();
  });
});

describe("WizardReviewStep summary", () => {
  it("lists Basics problems first and links to the step", () => {
    const onEditStep = vi.fn();
    render(
      <WizardReviewStep
        newEnv={{ ...baseEnv, name: "" }}
        onEditStep={onEditStep}
        problems={[
          { field: "name", message: "Enter a name for this environment." },
        ]}
      />,
    );
    const callout = screen.getByText("Basics needs attention.").parentElement;
    expect(callout).toHaveTextContent("Enter a name for this environment.");
    fireEvent.click(screen.getAllByRole("button", { name: "Go to Basics" })[0]);
    expect(onEditStep).toHaveBeenCalledWith("basic");
  });

  it("lists service problems with a link to Services", () => {
    const onEditStep = vi.fn();
    render(
      <WizardReviewStep
        newEnv={{ ...baseEnv, services: { eks: { enabled: true } } }}
        onEditStep={onEditStep}
        serviceProblems={[
          { field: "eks", message: "EKS requires VPC to be enabled" },
        ]}
      />,
    );
    const callout = screen.getByText("Services need attention.").parentElement;
    expect(callout).toHaveTextContent("EKS requires VPC to be enabled");
    fireEvent.click(screen.getByRole("button", { name: "Go to Services" }));
    expect(onEditStep).toHaveBeenCalledWith("services");
  });

  // A summary present whenever Review opens, not an event: no alert, so it
  // does not talk over the step heading on every visit.
  it("does not announce its problem lists as alerts", () => {
    render(
      <WizardReviewStep
        newEnv={{ ...baseEnv, name: "", services: { eks: { enabled: true } } }}
        onEditStep={() => {}}
        problems={[
          { field: "name", message: "Enter a name for this environment." },
        ]}
        serviceProblems={[
          { field: "eks", message: "EKS requires VPC to be enabled" },
        ]}
      />,
    );

    expect(screen.getByText("Basics needs attention.")).toBeInTheDocument();
    expect(screen.getByText("Services need attention.")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows each step with an Edit that jumps back to it", () => {
    const onEditStep = vi.fn();
    render(
      <WizardReviewStep
        newEnv={{
          ...baseEnv,
          services: {
            vpc: { enabled: true },
            eks: { enabled: true, helmCharts: { loki: { enabled: true } } },
          },
        }}
        onEditStep={onEditStep}
      />,
    );
    expect(screen.getByText("Resource prefix")).toBeInTheDocument();
    expect(screen.getByText("Loki")).toBeInTheDocument();
    // Empty values read "-", never an em dash.
    expect(screen.getAllByText("-").length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "Edit helm charts" }));
    expect(onEditStep).toHaveBeenCalledWith("helm");
  });
});

// Like the Helm step: Argo CD and Karpenter are always installed, a stored
// selection of them is not a chart the user picked.
// Review of #103 (2026-12-10): OpenPrime puts the environment's AWS key into
// the repository's Actions secrets on every push. Said before creating.
describe("WizardReviewStep pipeline secrets", () => {
  const appRepo = {
    enabled: true,
    provider: "github-app",
    installationId: "inst-mock-1",
    owner: "openprime",
    name: "demo-infra",
    url: "git@github.com:openprime/demo-infra.git",
    branch: "main",
  };

  it("says OpenPrime sets the AWS key in a GitHub App repository", () => {
    renderStep({ ...baseEnv, gitRepository: appRepo });
    expect(screen.getByText("Pipeline secrets")).toBeInTheDocument();
    expect(
      screen.getByText(
        "OpenPrime sets them on every push, with this environment's AWS key",
      ),
    ).toBeInTheDocument();
  });

  it("has no such row for an SSH repository", () => {
    renderStep({
      ...baseEnv,
      gitRepository: {
        enabled: true,
        url: "git@gitlab.com:acme/infra.git",
        branch: "main",
        sshKey: "key",
      },
    });
    expect(screen.queryByText("Pipeline secrets")).toBeNull();
  });
});

describe("WizardReviewStep Helm charts", () => {
  it("lists only the charts the Helm step lists", () => {
    renderStep({
      ...baseEnv,
      services: {
        eks: {
          enabled: true,
          helmCharts: {
            argocd: { enabled: true, customValues: false },
            loki: { enabled: true },
          },
        },
      },
    });
    expect(
      screen.getByRole("heading", { name: "Helm charts (1)" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Loki")).toBeInTheDocument();
    expect(screen.queryByText("ArgoCD")).toBeNull();
  });

  // OpenPrime keeps no custom values text (D-8): Review promises none.
  it("marks no chart as having custom values", () => {
    renderStep({
      ...baseEnv,
      services: {
        eks: {
          enabled: true,
          helmCharts: {
            loki: { enabled: true, customValues: true },
            prometheusStack: {
              enabled: true,
              customValues: true,
              values: "grafana:\n  replicas: 2",
            },
          },
        },
      },
    });
    expect(screen.getByText("Prometheus Stack")).toBeInTheDocument();
    expect(screen.getByText("Loki")).toBeInTheDocument();
    expect(screen.queryByText("Custom values")).toBeNull();
  });
});
