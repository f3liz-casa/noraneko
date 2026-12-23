import { getAction, Job, Workflow } from "../generated/index.js";

const checkout = getAction("actions/checkout@v5");
const setupNode = getAction("actions/setup-node@v4");

// This workflow only runs when its own file changes, so it references itself.
const self = ".github/workflows/copilot-setup-steps.yml";

const copilotSetupSteps = new Job("ubuntu-latest", {
    permissions: { contents: "read" },
}).steps(s => s
    .add(checkout({ name: "Checkout code" }))
    .add(setupNode({ with: { "node-version": 24 } }))
    .add({ name: "Install Dependencies", run: "npm ci" })
);

new Workflow({
    name: "Copilot Setup Steps",
    on: {
        workflow_dispatch: {},
        push: { paths: [self] },
        pull_request: { paths: [self] },
    },
}).jobs(j => j
    .add("copilot-setup-steps", copilotSetupSteps)
).build("copilot-setup-steps");
