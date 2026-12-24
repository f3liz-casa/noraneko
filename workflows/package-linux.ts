import { getAction, Job, Workflow } from "../generated/index.js";

// Linux(x86_64)で配るものを作る: pacman で入る package と、どの Linux でも動く tar.xz。
//   pack   dl.f3liz.casa の runtime に noraneko を入れて、包む
//   pacman 本物の Manjaro で package にして、入れて、起こして、外す
//   suite  包んだものを広げて、headless 試験を一周
// ここでは公開しない。できたものは、この run の artifact に置くだけ。

const checkout = getAction("actions/checkout@v5");
const mise = getAction("jdx/mise-action@v2");
const uploadArtifact = getAction("actions/upload-artifact@v4");
const downloadArtifact = getAction("actions/download-artifact@v4");

// dl にはまだ latest/linux-x86_64 が無いので、置き場所を名指しする
const RUNTIME = "283f9266dc/noraneko-162.0.2.en-US.linux-x86_64.tar.xz";

const pack = new Job("ubuntu-24.04", {
    permissions: { contents: "read" },
    "timeout-minutes": 30,
}).steps(s => s
    .add(checkout({ name: "Checkout" }))
    .add(mise({ name: "Tools from mise.toml (node, ruby)" }))
    .add({
        name: "Take the runtime from dl.f3liz.casa",
        env: { RUNTIME: `\${{ inputs.runtime || '${RUNTIME}' }}` },
        run: `curl -fsSL --retry 3 -o noraneko-linux-x86_64-moz-artifact.tar.xz "https://dl.f3liz.casa/noraneko-runtime/$RUNTIME"
sha256sum noraneko-linux-x86_64-moz-artifact.tar.xz
`,
    })
    .add({ name: "Dependencies", run: "mise exec -- npm ci" })
    .add({ name: "Pack", run: "mise exec -- npm run feles-build -- pack" })
    .add(uploadArtifact({
        name: "Hand it to the next jobs",
        with: {
            name: "packed",
            path: "_dist/package/*.tar.xz\n_dist/package/PKGBUILD",
            "if-no-files-found": "error",
            "compression-level": 0,
            "retention-days": 3,
        },
    }))
);

const pacman = new Job("ubuntu-24.04", {
    needs: "pack",
    permissions: { contents: "read" },
    "timeout-minutes": 30,
}).steps(s => s
    .add(checkout({ name: "Checkout" }))
    .add(downloadArtifact({ name: "What was packed", with: { name: "packed", path: "pack" } }))
    .add({
        name: "Make the package, install it on Manjaro, open it, remove it",
        run: `docker run --rm -v "$PWD/pack:/pack" -v "$PWD/packaging/arch:/arch:ro" manjarolinux/base:latest bash /arch/make-and-try.sh
cd pack
sha256sum *.pkg.tar.zst *.tar.xz | tee SHA256SUMS
`,
    })
    .add(uploadArtifact({
        name: "Keep the packages",
        with: {
            name: "noraneko-linux-x86_64",
            path: "pack/*.pkg.tar.zst\npack/*.tar.xz\npack/SHA256SUMS",
            "if-no-files-found": "error",
            "compression-level": 0,
        },
    }))
);

const suite = new Job("ubuntu-24.04", {
    needs: "pack",
    permissions: { contents: "read" },
    "timeout-minutes": 30,
}).steps(s => s
    .add(checkout({ name: "Checkout" }))
    .add(downloadArtifact({ name: "What was packed", with: { name: "packed", path: "pack" } }))
    .add({
        name: "Libraries Firefox needs, even headless",
        run: `sudo apt-get update -qq
sudo apt-get install -y -qq --no-install-recommends libgtk-3-0t64 libdbus-glib-1-2 libasound2t64 libx11-xcb1 libxtst6 >/dev/null
`,
    })
    .add({
        name: "Headless suite on what we hand out",
        run: `tar -xJf pack/*.tar.xz -C pack
ruby tools/scripts/tabbrowser-headless.rb --bin pack/noraneko/noraneko --out _dist/headless
`,
    })
    .add(uploadArtifact({
        name: "Keep what the suite saw",
        "if": "${{ failure() }}",
        with: {
            name: "headless",
            path: "_dist/headless/*.json\n_dist/headless/*.log",
            "if-no-files-found": "ignore",
        },
    }))
);

new Workflow({
    name: "Package for Linux",
    on: {
        workflow_dispatch: {
            inputs: {
                runtime: {
                    description: "dl.f3liz.casa/noraneko-runtime/ の下の置き場所。空なら、いつもの版",
                    type: "string",
                    default: "",
                    required: false,
                },
            },
        },
        pull_request: {
            paths: [
                ".github/workflows/package-linux.yml",
                "workflows/package-linux.ts",
                "packaging/**",
                "tools/lib/packer.rb",
            ],
        },
    },
}).jobs(j => j
    .add("pack", pack)
    .add("pacman", pacman)
    .add("suite", suite)
).build("package-linux");
