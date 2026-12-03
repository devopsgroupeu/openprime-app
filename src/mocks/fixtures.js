// Canned data used by the MSW mock handlers (mock mode + tests).

export const currentUser = {
  id: "mock-user-1",
  username: "mockuser",
  email: "mock@openprime.dev",
  firstName: "Mock",
  lastName: "User",
  fullName: "Mock User",
  roles: ["user"],
  preferences: {
    theme: "dark",
    defaultProvider: "aws",
    defaultRegion: "eu-west-1",
  },
};

// Shaped like the backend's environment JSON (Environment.toJSON: snake_case,
// git_repository redacted to sshKeyConfigured / sshKeyFingerprint). The status
// is what jobService writes; the badge reads the last job outcome: demo-prod is
// Ready (generated and pushed), demo-staging Not generated, analytics-dev Failed.
export const environments = [
  {
    id: "env-001",
    name: "demo-prod",
    global_prefix: "op-",
    provider: "aws",
    region: "eu-west-1",
    location: null,
    domain: "demo.openprime.dev",
    status: "running",
    state_key: "env/env-001",
    last_generate_at: "2026-06-20T11:40:00Z",
    last_generate_status: "succeeded",
    last_generate_error: null,
    last_push_at: "2026-06-20T11:46:00Z",
    last_push_status: "succeeded",
    last_push_error: null,
    last_push_commit: "abc1234",
    user_id: "mock-user-1",
    cloud_credential_id: "cred-001",
    cloudCredential: {
      id: "cred-001",
      name: "aws-sandbox",
      identifier: "123456789012",
      provider: "aws",
    },
    // Catalog keys and offered values, like an environment the wizard saved.
    services: {
      vpc: {
        enabled: true,
        cidr: "10.0.0.0/16",
        azCount: 3,
        natGateway: "ONE_PER_AZ",
        enableDnsSupport: true,
        enableDnsHostnames: true,
      },
      eks: {
        enabled: true,
        kubernetesVersion: "1.35",
        karpenterEnabled: true,
        endpointPublicAccess: true,
        defaultNodeGroupInstanceTypes: ["t4g.large"],
        defaultNodeGroupMinSize: 2,
        defaultNodeGroupMaxSize: 6,
        defaultNodeGroupDesiredSize: 3,
        // Keys must match HELM_CHARTS_CONFIG / the templates' @section paths
        // (camelCase). The stale kebab-case keys this fixture used to carry
        // matched neither, so generation silently dropped them.
        helmCharts: {
          certManager: {
            enabled: true,
            version: "1.4.1",
            namespace: "cert-manager",
            // Saved custom values (shown on the detail page and in the
            // wizard); generation does not apply them yet.
            customValues: true,
            values: [
              "replicaCount: 2",
              "crds:",
              "  enabled: true",
              "prometheus:",
              "  enabled: true",
            ].join("\n"),
          },
          prometheusStack: {
            enabled: true,
            version: "2.4.5",
            namespace: "monitoring",
          },
          // Removed from the catalog in app 1.13.1 — deploys nowhere. Kept here
          // so the wizard's pruning of orphaned chart keys stays covered.
          thanos: {
            enabled: true,
            version: "1.0.0",
            namespace: "monitoring",
          },
        },
      },
      rds: {
        enabled: true,
        engine: "postgres",
        version: "16",
        majorEngineVersion: "16",
        family: "postgres16",
        instanceClass: "db.t3.medium",
        allocatedStorage: 100,
        backupRetention: 7,
        multiAz: true,
      },
    },
    terraform_backend: {
      enabled: true,
      bucketName: "op-demo-tf-state",
      region: "eu-west-1",
      lockingMechanism: "DynamoDB",
      tableName: "op-demo-tf-locks",
    },
    // As the API sends it: never the deploy key itself, only that one is set
    // and its fingerprint (backend utils/sshKey.js redactGitRepository).
    git_repository: {
      enabled: true,
      url: "git@github.com:openprime/demo-infra.git",
      branch: "main",
      sshKeyConfigured: true,
      sshKeyFingerprint: "SHA256:mockDemoInfraDeployKey",
    },
    created_at: "2026-06-01T10:00:00Z",
    updated_at: "2026-06-20T12:00:00Z",
  },
  {
    id: "env-002",
    name: "demo-staging",
    global_prefix: "op-",
    provider: "aws",
    region: "eu-west-2",
    location: null,
    domain: null,
    status: "pending",
    state_key: "env/env-002",
    last_generate_at: null,
    last_generate_status: null,
    last_generate_error: null,
    last_push_at: null,
    last_push_status: null,
    last_push_error: null,
    last_push_commit: null,
    user_id: "mock-user-1",
    cloud_credential_id: null,
    cloudCredential: null,
    services: {
      vpc: { enabled: true, cidr: "10.10.0.0/16", azCount: 2 },
      eks: { enabled: true, kubernetesVersion: "1.36" },
    },
    terraform_backend: { enabled: false },
    git_repository: null,
    created_at: "2026-06-05T09:00:00Z",
    updated_at: "2026-06-18T08:30:00Z",
  },
  {
    id: "env-003",
    name: "analytics-dev",
    global_prefix: "an-",
    provider: "aws",
    region: "us-east-1",
    location: null,
    domain: null,
    status: "failed",
    state_key: "env/env-003",
    last_generate_at: "2026-11-20T08:15:00Z",
    last_generate_status: "failed",
    last_generate_error:
      "Failed to generate infrastructure: Couldn't create the Terraform state bucket an-tf-state: AccessDenied for s3:CreateBucket. Use credentials that can create S3 buckets.",
    last_push_at: null,
    last_push_status: null,
    last_push_error: null,
    last_push_commit: null,
    user_id: "mock-user-1",
    cloud_credential_id: "cred-002",
    cloudCredential: {
      id: "cred-002",
      name: "prod-readonly",
      identifier: "210987654321",
      provider: "aws",
    },
    services: {
      vpc: {
        enabled: true,
        cidr: "10.20.0.0/16",
        azCount: 2,
        natGateway: "SINGLE",
      },
      s3: { enabled: true, bucketNames: ["an-raw-events", "an-curated"] },
      opensearch: {
        enabled: true,
        // Rotated out of the catalog on purpose: the edit wizard shows its
        // "no longer offered" warning here (and only here).
        version: "OpenSearch_2.13",
        instanceType: "m7g.large.search",
        instanceCount: 2,
      },
    },
    terraform_backend: {
      enabled: true,
      bucketName: "an-tf-state",
      region: "us-east-1",
      lockingMechanism: "s3",
    },
    git_repository: null,
    created_at: "2026-11-19T16:00:00Z",
    updated_at: "2026-11-20T08:10:00Z",
  },
];

export const credentials = [
  {
    id: "cred-001",
    name: "aws-sandbox",
    provider: "aws",
    identifier: "123456789012",
    isDefault: true,
    lastValidated: "2026-11-20T09:00:00Z",
    created_at: "2026-05-01T00:00:00Z",
  },
  {
    id: "cred-002",
    name: "prod-readonly",
    provider: "aws",
    identifier: "210987654321",
    isDefault: false,
    lastValidated: null,
    created_at: "2026-06-12T00:00:00Z",
  },
];
