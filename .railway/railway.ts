import { defineRailway, github, project, service } from "railway/iac";
// This repository manages only its own resources in the environment. Other
// repositories export their own partial name.
// See https://docs.railway.com/infrastructure-as-code#multi-repo-projects
export const partial = "tairly-api";
export default defineRailway(() => {
  const tairlyApi = service("tairly-api", {
    source: github("fahadsubzwari924/ats-fit-backend", { branch: "master", checkSuites: false }),
    build: { buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "Dockerfile" },
    healthcheck: "/api/v1/health",
    healthcheckTimeout: 100,
    preDeploy: "npm run migration:run:prod",
    // restartPolicyType is omitted on purpose: Railway defaults to ON_FAILURE and
    // reports that default as null, so setting it explicitly shows as permanent drift.
    deploy: { restartPolicyMaxRetries: 3 },
    replicas: { "us-west2": 1 },
    domains: ["api.tairly.com"],
  });

  return project("tairly", {
    variables: { managed: false },
    resources: [tairlyApi],
  });
});
