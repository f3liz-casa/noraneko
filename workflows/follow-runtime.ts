import { getAction, Job, Workflow } from "../generated/index.js";

// 新しい runtime で noraneko を建て、tabbrowser の headless 試験を一周させる(Drops 設計案の段階 2)。
// 通ったら gecko.lock を、いま dl.f3liz.casa が配っている runtime に合わせる PR を開く。
// なぜ runtime 側の同期 PR ではなくここか: 同期 PR はまだ焼けていない(binary が無い)。
// 焼けて dl に並んだ runtime を、毎日ここで拾う。docs/decisions/0004-follow-the-runtime.md

const checkout = getAction("actions/checkout@v5");
const mise = getAction("jdx/mise-action@v2");
const uploadArtifact = getAction("actions/upload-artifact@v4");

const self = ".github/workflows/follow-runtime.yml";

const follow = new Job("ubuntu-24.04-arm", {
    // dl.f3liz.casa の runtime は linux では aarch64 だけ。runner もそれに合わせる
    permissions: { contents: "write", "pull-requests": "write" },
    "timeout-minutes": 60,
}).steps(s => s
    .add(checkout({ name: "Checkout" }))
    .add(mise({ name: "Tools from mise.toml (node, ruby)" }))
    .add({
        name: "Libraries Firefox needs, even headless",
        run: `sudo apt-get update -qq
sudo apt-get install -y -qq --no-install-recommends libgtk-3-0t64 libdbus-glib-1-2 libasound2t64 libx11-xcb1 libxtst6 >/dev/null
`,
    })
    .add({ name: "Dependencies", run: "mise exec -- npm ci" })
    .add({
        name: "Build and mount noraneko on the newest runtime",
        run: "mise exec -- npm run feles-build -- prepare stage",
    })
    .add({
        name: "Which runtime is this",
        run: "mise exec -- ruby tools/scripts/follow-runtime.rb info",
        env: { GH_TOKEN: "${{ github.token }}" },
    })
    .add({
        id: "headless",
        name: "tabbrowser headless suite",
        run: "mise exec -- npm run test:tabbrowser -- --out _dist/headless",
    })
    .add({
        name: "How far apart the anchors are",
        "if": "${{ always() }}",
        run: "mise exec -- npm run check:gecko -- --remote",
    })
    .add(uploadArtifact({
        name: "Keep what the suite saw",
        "if": "${{ always() }}",
        with: {
            name: "tabbrowser-headless",
            path: "_dist/headless/*.json\n_dist/headless/*.log",
            "if-no-files-found": "ignore",
        },
    }))
    .add({
        id: "bump",
        name: "Move gecko.lock to this runtime",
        "if": "${{ github.event_name != 'pull_request' }}",
        run: "mise exec -- ruby tools/scripts/follow-runtime.rb bump _dist/headless/result.json",
        env: { GH_TOKEN: "${{ github.token }}" },
    })
    .add({
        name: "Open a PR for it",
        "if": "${{ steps.bump.outputs.changed == 'true' }}",
        env: {
            GH_TOKEN: "${{ github.token }}",
            GECKO: "${{ steps.bump.outputs.gecko }}",
            COMMIT: "${{ steps.bump.outputs.commit }}",
            VERIFIED: "${{ steps.bump.outputs.verified }}",
            BASE: "${{ github.event.repository.default_branch }}",
        },
        run: `branch="follow-runtime/gecko-$GECKO"
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git switch -c "$branch"
git commit -am "gecko.lock: runtime を $GECKO に(\${COMMIT:0:10})"
git push --force-with-lease origin "$branch"
if [ -z "$(gh pr list --head "$branch" --json number --jq '.[].number')" ]; then
  gh pr create --draft --base "$BASE" --head "$branch" \\
    --title "gecko.lock: runtime を $GECKO に" \\
    --body "dl.f3liz.casa の runtime $GECKO(\${COMMIT:0:10})で noraneko を建て、tabbrowser の headless 試験が通った。tabbrowser verified: $VERIFIED。この run: \${{ github.server_url }}/\${{ github.repository }}/actions/runs/\${{ github.run_id }}"
fi
`,
    })
);

new Workflow({
    name: "Follow runtime",
    on: {
        schedule: [{ cron: "0 3 * * *" }],
        workflow_dispatch: {},
        pull_request: {
            paths: [
                self,
                "workflows/follow-runtime.ts",
                "tools/scripts/tabbrowser-headless.rb",
                "tools/scripts/follow-runtime.rb",
                "gecko.lock",
                "browser-features/chrome/features/tabbrowser/**",
                "browser-features/webext-actors/**", // 内蔵の actor は kit で組む(0007)。組めるかと、起きるかを見る
                "kit/**",
                "browser-features/modules/modules/BrowserGlue.sys.mts", // 起動時の actor の選びかた
                "browser-features/modules/modules/NoranekoStartup.sys.mts",
                "tools/lib/dev_env_manager.rb", // 試験の profile の pref
                "package.json", // 道具の版と、組みかた(0008)
                "package-lock.json",
                "mise.toml",
                "tools/lib/builder.rb",
            ],
        },
    },
}).jobs(j => j
    .add("follow", follow)
).build("follow-runtime");
