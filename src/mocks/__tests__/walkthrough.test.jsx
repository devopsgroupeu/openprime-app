import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { server } from "../server";
import { walkthroughSeed } from "../handlers";
import {
  OnboardingProvider,
  useOnboarding,
} from "../../contexts/OnboardingContext";

// ?mock=<scenario> starts mock mode at a step of the setup guide, so each
// step's click can be tried without doing the ones before it. The guide
// works the steps out from the data, as it does with the real backend.
function Current() {
  const guide = useOnboarding();
  return <p>{guide.ready ? (guide.current ?? "all done") : "loading"}</p>;
}

describe("mock walkthrough scenarios", () => {
  it.each([
    ["empty", "aws"],
    ["step1", "aws"],
    ["step2", "github"],
    ["step3", "environment"],
    ["step4", "push"],
    ["step5", "deploy"],
    ["done", "all done"],
  ])("?mock=%s starts the guide at %s", async (scenario, step) => {
    const seed = walkthroughSeed(scenario);
    server.use(
      http.get("*/users/me/preferences", () =>
        HttpResponse.json({ preferences: seed.preferences }),
      ),
      http.get("*/cloud-credentials", () =>
        HttpResponse.json({ credentials: seed.credentials }),
      ),
      http.get("*/github/installations", () =>
        HttpResponse.json({
          installations: seed.github
            ? [{ id: "inst-1", accountLogin: "acme", revoked: false }]
            : [],
        }),
      ),
    );
    render(
      <OnboardingProvider environments={seed.environments}>
        <Current />
      </OnboardingProvider>,
    );
    expect(await screen.findByText(step)).toBeInTheDocument();
  });

  it("starts nothing for another value", () => {
    expect(walkthroughSeed("step6")).toBeNull();
    expect(walkthroughSeed(null)).toBeNull();
  });
});
