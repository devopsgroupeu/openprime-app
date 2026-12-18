import { delay, http, HttpResponse } from "msw";
import { environments, credentials, currentUser } from "./fixtures";

// Wildcard origins (`*/...`) so handlers match regardless of the configured API base URL.
import catalog from "./catalog.json";

const MOCK_ANSWER =
  '(mock answer) One NAT gateway per availability zone keeps private subnets online when a zone fails. A single shared gateway costs less, which is fine for development.\n\n```json\n{"natGateway": "ONE_PER_AZ"}\n```';

// Walkthrough mode: open the app with ?mock=empty to start with no environments
// and no credentials and keep whatever you create (sessionStorage, so a reload
// keeps it and ?mock=empty starts over). It exists to walk the onboarding guide
// end to end. Without the flag the fixtures are served exactly as before.
//
// ?mock=step1 (the same as empty) to ?mock=step5 start at that step of the
// setup guide, with the steps before it done as a user would have done them:
// an AWS key (step 2), GitHub connected (step 3), an environment with a
// repository (step 4), pushed (step 5). ?mock=done has all five done (the
// guide is gone). Only the AWS key itself is missing: it lives in
// the page's memory, so step 5's deployment guide cannot fill it in (as
// after a reload).
const WALKTHROUGH_KEY = "openprime-mock-walkthrough";
const SCENARIOS = {
  empty: 1,
  step1: 1,
  step2: 2,
  step3: 3,
  step4: 4,
  step5: 5,
  done: 6,
};
export const walkthroughSeed = (scenario) => {
  const step = SCENARIOS[scenario];
  if (!step) return null;
  const [first] = environments;
  // Created in the wizard (step 3), not generated or pushed yet.
  const created = {
    ...first,
    status: "pending",
    last_generate_at: null,
    last_generate_status: null,
    last_generate_error: null,
    last_push_at: null,
    last_push_status: null,
    last_push_error: null,
    last_push_commit: null,
  };
  return {
    environments: step >= 5 ? [first] : step === 4 ? [created] : [],
    credentials: step >= 2 ? [credentials[0]] : [],
    github: step >= 3,
    preferences:
      step > 5 ? { onboarding: { deployedEnvironments: [first.id] } } : {},
    seq: 0,
  };
};
const walkthrough = (() => {
  if (typeof window === "undefined") return null;
  try {
    const fresh = walkthroughSeed(
      new URLSearchParams(window.location.search).get("mock"),
    );
    if (fresh) {
      sessionStorage.setItem(WALKTHROUGH_KEY, JSON.stringify(fresh));
      // Start over once. Left in the address, any reload (the dev server
      // reloads on every code change) would wipe what was created since.
      const url = new URL(window.location.href);
      url.searchParams.delete("mock");
      window.history.replaceState(window.history.state, "", url);
      return fresh;
    }
    const saved = sessionStorage.getItem(WALKTHROUGH_KEY);
    return saved ? JSON.parse(saved) : null;
  } catch {
    return null;
  }
})();
const saveWalkthrough = () => {
  try {
    sessionStorage.setItem(WALKTHROUGH_KEY, JSON.stringify(walkthrough));
  } catch {
    // Storage blocked: the walkthrough still works until the next reload.
  }
};
const now = () => new Date().toISOString();

// The environments as the backend's database would have them: the fixtures
// (none in the walkthrough), then what the session created, edited and
// deleted and what finished jobs stored on them (jobService.persistOutcome and
// the lifecycle status). The list reloads whenever it opens, so it must read
// them back. Kept until a reload (in the walkthrough, in sessionStorage);
// tests reset it.
const initialEnvironments = () =>
  walkthrough ? walkthrough.environments : environments;
let stored = initialEnvironments();
let created = 0;
// Stored and merged one level deep like the backend, so the setup guide's
// ticks survive a reload. Outside the walkthrough a copy, so tests cannot
// change the fixture for each other.
let fixturePreferences = { ...currentUser.preferences };
export const resetMockState = () => {
  stored = initialEnvironments();
  created = 0;
  fixturePreferences = { ...currentUser.preferences };
};
const setStored = (next) => {
  stored = next;
  if (walkthrough) {
    walkthrough.environments = next;
    saveWalkthrough();
  }
};
const findStored = (id) => stored.find((env) => env.id === id);
const store = (env) => {
  setStored(stored.map((e) => (e.id === env.id ? env : e)));
  return env;
};
const credList = () => (walkthrough ? walkthrough.credentials : credentials);
const prefs = () =>
  walkthrough ? (walkthrough.preferences ||= {}) : fixturePreferences;

// A repository the way the API sends it back: never the deploy key, but
// whether one is set and its fingerprint (backend utils/sshKey.js). A blank key
// keeps the stored one, as on the server, or the one the request says is set.
const mockFingerprint = (key) => {
  let hash = 0;
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return `SHA256:mock${hash.toString(36)}`;
};
const redactGit = (submitted, previous) => {
  if (!submitted) return submitted;
  const { sshKey, sshKeyConfigured, sshKeyFingerprint, ...rest } = submitted;
  return sshKey?.trim()
    ? {
        ...rest,
        sshKeyConfigured: true,
        sshKeyFingerprint: mockFingerprint(sshKey),
      }
    : {
        ...rest,
        sshKeyConfigured: Boolean(
          previous?.sshKeyConfigured || sshKeyConfigured,
        ),
        sshKeyFingerprint:
          previous?.sshKeyFingerprint ?? sshKeyFingerprint ?? null,
      };
};

// The wizard writes camelCase; the API answers snake_case and never sends the
// deploy key back, only whether one is set (Environment.toJSON).
const SNAKE = {
  globalPrefix: "global_prefix",
  terraformBackend: "terraform_backend",
  gitRepository: "git_repository",
  cloudCredentialId: "cloud_credential_id",
  stateKey: "state_key",
};
const asStored = (body, previous) =>
  Object.fromEntries(
    Object.entries(body).map(([key, value]) =>
      key === "gitRepository"
        ? ["git_repository", redactGit(value, previous?.git_repository)]
        : [SNAKE[key] ?? key, value],
    ),
  );

// Job ids carry their kind and environment: job-<kind>-<environment id>.
const jobOf = (jobId) => {
  const [, kind, environmentId] =
    /^job-(generate|push)-(.+)$/.exec(jobId) ?? [];
  return { kind: kind ?? "generate", environmentId };
};

const mockInstallation = {
  id: "inst-mock-1",
  installationId: 4242,
  accountLogin: "openprime",
  accountType: "Organization",
  repositorySelection: "selected",
  githubUserLogin: "demo",
  revoked: false,
  settingsUrl: "https://github.com/settings/installations/4242",
};
const mockRepository = (name) => ({
  id: name.length,
  owner: "openprime",
  name,
  fullName: `openprime/${name}`,
  private: true,
  defaultBranch: "main",
  empty: true,
});
const mockRepositories = [
  mockRepository("demo-infra"),
  mockRepository("platform"),
];

export const handlers = [
  // The real catalog, extracted from the templates repo. Mock mode is the only
  // place the runtime-catalog path can be exercised without a backend, and a
  // hand-written stub would agree with whatever the code does.
  //
  // `window.__e2eCatalog` lets an e2e serve a different document without editing
  // the checked-in fixture, which has to stay parity-clean for `catalog:check`.
  // MSW resolvers run in the page, not in the service worker, so `window` is
  // reachable here.
  //
  // This resolver only ever RUNS in mock mode — `index.jsx` imports ./mocks
  // behind `isMockMode()`. It is still BUNDLED into a production build as a lazy
  // chunk, because a dynamic import is a build-time edge regardless of the
  // runtime guard. Checked, not assumed: a clean `npm run build` emits
  // `assets/browser-*.js` carrying this module, and production serves it.
  http.get("*/catalog", () =>
    HttpResponse.json(
      (typeof window !== "undefined" && window.__e2eCatalog) || catalog,
    ),
  ),

  // --- GitHub App (backend /api/github) ---
  // One connected account with two repositories. Connect comes straight back
  // to the callback, with GitHub's own `code` and `state` names.
  http.get("*/github/status", () => HttpResponse.json({ enabled: true })),
  http.get("*/github/authorize-url", () =>
    HttpResponse.json({
      url: "/github/callback?code=mock-code&state=mock-state",
      state: "mock-state",
    }),
  ),
  http.post("*/github/connect", () => {
    if (walkthrough) {
      walkthrough.github = true;
      saveWalkthrough();
    }
    return HttpResponse.json(
      { installations: [mockInstallation], installation: mockInstallation },
      { status: 201 },
    );
  }),
  // The walkthrough starts without GitHub until step 3 (or Connect).
  http.get("*/github/installations", () =>
    HttpResponse.json({
      installations:
        walkthrough && !walkthrough.github ? [] : [mockInstallation],
    }),
  ),
  // Add account: GitHub's install page, which comes back like Connect.
  http.get("*/github/install-url", () =>
    HttpResponse.json({
      url: "/github/callback?code=mock-code&state=mock-state&installation_id=4242&setup_action=install",
      state: "mock-state",
    }),
  ),
  http.delete("*/github/installations/:id", () =>
    HttpResponse.json({ settingsUrl: mockInstallation.settingsUrl }),
  ),
  http.get("*/github/installations/:id/repositories", () =>
    HttpResponse.json({ repositories: mockRepositories }),
  ),
  http.post("*/github/installations/:id/repositories", async ({ request }) => {
    const { name } = await request.json();
    if (mockRepositories.some((repo) => repo.name === name)) {
      return HttpResponse.json(
        { error: "A repository with this name already exists" },
        { status: 409 },
      );
    }
    return HttpResponse.json(
      { repository: mockRepository(name) },
      { status: 201 },
    );
  }),

  // --- User ---
  http.get("*/users/me", () => HttpResponse.json(currentUser)),
  http.get("*/users/me/preferences", () =>
    HttpResponse.json({ preferences: prefs() }),
  ),
  http.put("*/users/me/profile", async ({ request }) =>
    HttpResponse.json({ ...currentUser, ...(await request.json()) }),
  ),
  http.put("*/users/me/preferences", async ({ request }) => {
    Object.assign(prefs(), await request.json());
    if (walkthrough) saveWalkthrough();
    return HttpResponse.json({
      message: "Preferences updated successfully",
      preferences: prefs(),
    });
  }),

  // --- Environments ---
  http.get("*/environments", () => HttpResponse.json(stored)),
  http.get("*/environments/:id", ({ params }) => {
    const env = findStored(params.id);
    return env
      ? HttpResponse.json(env)
      : new HttpResponse(null, { status: 404 });
  }),
  http.post("*/environments", async ({ request }) => {
    const at = now();
    const env = {
      ...asStored(await request.json()),
      // The walkthrough's counter outlives a reload, so its ids stay unique.
      id: walkthrough ? `env-${++walkthrough.seq}` : `env-new-${++created}`,
      status: "pending",
      created_at: at,
      updated_at: at,
    };
    setStored([env, ...stored]);
    return HttpResponse.json(env, { status: 201 });
  }),
  http.put("*/environments/:id", async ({ request, params }) => {
    const env = findStored(params.id);
    if (!env) return new HttpResponse(null, { status: 404 });
    return HttpResponse.json(
      store({
        ...env,
        ...asStored(await request.json(), env),
        id: env.id,
        updated_at: now(),
      }),
    );
  }),
  http.delete("*/environments/:id", ({ params }) => {
    setStored(stored.filter((env) => env.id !== params.id));
    return HttpResponse.json({ success: true });
  }),
  // Shaped like the backend's 201: the wizard reads data.bucketName, named
  // <account id>-terraform-<environment> (backend environmentController).
  http.post("*/environments/terraform-backend/create", async ({ request }) => {
    const body = await request.json();
    const cred = credList().find((c) => c.id === body.cloudCredentialId);
    const account = /^\d{12}$/.test(cred?.identifier || "")
      ? cred.identifier
      : "123456789012";
    const name = String(body.environmentName || "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "-");
    return HttpResponse.json(
      {
        success: true,
        message: "Terraform backend resources created successfully",
        data: {
          bucketName: `${account}-terraform-${name}`,
          region: body.region,
        },
      },
      { status: 201 },
    );
  }),
  // Async job model: enqueue returns 202 + jobId, UI polls /jobs/:jobId,
  // then downloads the artifact for generate jobs.
  http.post("*/environments/:id/generate", ({ params }) =>
    HttpResponse.json(
      {
        jobId: `job-generate-${params.id}`,
        type: "generate",
        status: "queued",
      },
      { status: 202 },
    ),
  ),
  // The poll below stores the push on the environment (last_push_status
  // "succeeded"), which is what ticks the setup guide's push step.
  http.post("*/environments/:id/push", ({ params }) =>
    HttpResponse.json(
      { jobId: `job-push-${params.id}`, type: "push", status: "queued" },
      { status: 202 },
    ),
  ),
  http.get("*/jobs/:jobId", ({ params }) => {
    const { kind, environmentId } = jobOf(String(params.jobId));
    const isPush = kind === "push";
    const env = findStored(environmentId);
    if (env) {
      const at = now();
      store({
        ...env,
        status: "running",
        [`last_${kind}_at`]: at,
        [`last_${kind}_status`]: "succeeded",
        [`last_${kind}_error`]: null,
        updated_at: at,
      });
    }
    return HttpResponse.json({
      id: params.jobId,
      type: isPush ? "push" : "generate",
      status: "succeeded",
      attempts: 1,
      maxAttempts: 3,
      result: isPush
        ? { message: "Infrastructure pushed to Git", commit: "abc1234" }
        : {
            message: "Infrastructure generated successfully",
            downloadUrl: `/jobs/${params.jobId}/download`,
          },
      error: null,
    });
  }),
  http.get("*/jobs/:jobId/download", () =>
    HttpResponse.arrayBuffer(
      new TextEncoder().encode("PK\x03\x04 mock-zip").buffer,
      {
        headers: { "Content-Type": "application/zip" },
      },
    ),
  ),

  // --- Cloud credentials ---
  http.get("*/cloud-credentials", () =>
    HttpResponse.json({ credentials: credList() }),
  ),
  // Same envelope as the backend: the edit dialog reads `credential`.
  http.get("*/cloud-credentials/:id", ({ params }) =>
    HttpResponse.json({
      credential: credList().find((c) => c.id === params.id) || credList()[0],
    }),
  ),
  // Same shape as the backend: the environments that use this credential.
  http.get("*/cloud-credentials/:id/usage", ({ params }) => {
    const users = stored
      .filter((env) => env.cloud_credential_id === params.id)
      .map(({ id, name }) => ({ id, name }));
    return HttpResponse.json({ count: users.length, environments: users });
  }),
  http.post("*/cloud-credentials", async ({ request }) => {
    const body = await request.json();
    if (!walkthrough) {
      return HttpResponse.json({ id: "cred-new", ...body }, { status: 201 });
    }
    // Keep only what the list shows: whatever was typed as a secret is not
    // written to sessionStorage.
    const cred = {
      id: `cred-${++walkthrough.seq}`,
      name: body.name,
      provider: body.provider || "aws",
      // The account ID for a guided connect (not a secret); kept so the
      // wizard's bucket preview reads like the real one.
      identifier: body.identifier || "AKIA****MOCK",
      isDefault: Boolean(body.isDefault),
      created_at: now(),
    };
    walkthrough.credentials.push(cred);
    saveWalkthrough();
    return HttpResponse.json(cred, { status: 201 });
  }),
  http.put("*/cloud-credentials/:id", async ({ request, params }) =>
    HttpResponse.json({ id: params.id, ...(await request.json()) }),
  ),
  http.delete("*/cloud-credentials/:id", ({ params }) => {
    if (walkthrough) {
      walkthrough.credentials = walkthrough.credentials.filter(
        (c) => c.id !== params.id,
      );
      saveWalkthrough();
    }
    return HttpResponse.json({ success: true });
  }),

  // --- AI assistant ---
  // Streams like the backend: server-sent events with text chunks, then done.
  http.post("*/ai/chat", async () => {
    await delay(800);
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        for (const chunk of MOCK_ANSWER.match(/.{1,24}/gs)) {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ chunk })}\n\n`),
          );
          await delay(40);
        }
        controller.enqueue(encoder.encode('data: {"done":true}\n\n'));
        controller.close();
      },
    });
    return new HttpResponse(stream, {
      headers: { "Content-Type": "text/event-stream" },
    });
  }),
];
