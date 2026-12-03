import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { OnboardingProvider } from "../../../contexts/OnboardingContext";
import EnvironmentHeader from "../EnvironmentHeader";

// Created in the guide, not generated or pushed yet: the push step is next.
const environment = {
  id: "env-9",
  name: "guided",
  status: "pending",
  region: "us-east-1",
  last_generate_status: null,
  last_push_status: null,
  git_repository: {
    enabled: true,
    url: "git@github.com:acme/infra.git",
    branch: "main",
  },
};

const renderHeader = ({ guided }) => {
  const header = (
    <EnvironmentHeader
      environment={environment}
      status="not-generated"
      running={null}
      canPush
      onGenerate={vi.fn()}
      onPush={vi.fn()}
      onCopyId={vi.fn()}
      onCopyLink={vi.fn()}
      onDelete={vi.fn()}
    />
  );
  return render(
    <MemoryRouter>
      <TooltipProvider>
        {guided ? (
          <OnboardingProvider environments={[environment]}>
            {header}
          </OnboardingProvider>
        ) : (
          header
        )}
      </TooltipProvider>
    </MemoryRouter>,
  );
};

const openMore = async () => {
  fireEvent.pointerDown(
    screen.getByRole("button", { name: "More actions for guided" }),
    { button: 0, ctrlKey: false },
  );
  return screen.findByRole("menu");
};

// jsdom has no media queries: the classes say what hides below lg.
describe("EnvironmentHeader below lg", () => {
  it("moves Push to git and Edit into the menu", async () => {
    renderHeader({ guided: false });

    const pushButton = await screen.findByRole("button", {
      name: "Push to git",
    });
    expect(pushButton.parentElement).toHaveClass("max-lg:hidden");
    expect(screen.getByRole("link", { name: "Edit" })).toHaveClass(
      "max-lg:hidden",
    );
    const menu = await openMore();
    expect(
      within(menu).getByRole("menuitem", { name: "Push to git" }),
    ).toHaveClass("lg:hidden");
    expect(within(menu).getByRole("menuitem", { name: "Edit" })).toHaveClass(
      "lg:hidden",
    );
  });

  // As on main, both stay buttons while the guide's push step points at
  // them (push-button, edit-button), so its highlight can ring them.
  it("keeps Push to git and Edit as buttons at the guide's push step", async () => {
    renderHeader({ guided: true });

    const pushButton = await screen.findByRole("button", {
      name: "Push to git",
    });
    // The guide is ready once its preferences and credentials loaded.
    await vi.waitFor(() =>
      expect(pushButton.parentElement).not.toHaveClass("max-lg:hidden"),
    );
    expect(pushButton).toHaveAttribute("data-guide", "push-button");
    const edit = screen.getByRole("link", { name: "Edit" });
    expect(edit).not.toHaveClass("max-lg:hidden");
    expect(edit).toHaveAttribute("data-guide", "edit-button");
    const menu = await openMore();
    expect(
      within(menu).queryByRole("menuitem", { name: "Push to git" }),
    ).toBeNull();
    expect(within(menu).queryByRole("menuitem", { name: "Edit" })).toBeNull();
  });
});
