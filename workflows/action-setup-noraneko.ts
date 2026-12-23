import { Action, getAction } from "../generated/index.js";

const setupNode = getAction("actions/setup-node@v4");

new Action({
    name: "Setup Noraneko Build Environment",
    description: "Sets up Node.js and installs Noraneko dependencies",
}).steps(s => s
    .add(setupNode({ with: { "node-version": 24 } }))
    .add({
        name: "Install Noraneko dependencies",
        run: "npm ci",
        shell: "bash",
        "working-directory": "${{ github.workspace }}/noraneko",
    })
).build("setup-noraneko");
