import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import GitRepositorySection from "../basic-config/GitRepositorySection";
import { TooltipProvider } from "@/components/ui/tooltip";

// Chosen in the setup guide's step 2: GitLab or another Git host. A new
// repository then starts on SSH, though this OpenPrime has a GitHub App.
vi.mock("../../../../contexts/OnboardingContext", () => ({
  useOnboarding: () => ({ sshRepository: true }),
}));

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

it("starts a new repository on SSH after GitLab was chosen in the guide", async () => {
  render(
    <MemoryRouter>
      <TooltipProvider>
        <GitRepositorySection
          newEnv={{ services: {}, gitRepository: { enabled: true } }}
          setNewEnv={() => {}}
          sshKeys={sshKeys}
        />
      </TooltipProvider>
    </MemoryRouter>,
  );

  await waitFor(() =>
    expect(screen.getByLabelText("Connect with")).toHaveValue("ssh"),
  );
  expect(screen.getByLabelText("Repository URL")).toBeInTheDocument();
});
