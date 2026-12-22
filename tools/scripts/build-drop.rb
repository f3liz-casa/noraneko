#!/usr/bin/env ruby
# SPDX-License-Identifier: MPL-2.0
#
# 内蔵の actor を、手元で試す drop(xpi と manifest.json)にする。
#
#   deno task drop:build --uuid <uuid> --name <name> [--note "..."] <actor>...
#
# 組むのは kit/build-drop.rb(registry と同じ道具。Drops 設計案の段階 5、docs/decisions/0007)。
# ここは置き場を渡すだけ: 先に `deno task build`(browser-features/webext-actors)で _dist を作っておく。
ROOT = File.expand_path("../..", __dir__)
env = {
  "BUILD_ROOT" => ROOT,
  "BUILD_ACTORS" => File.join(ROOT, "browser-features", "webext-actors"),
  "BUILD_OUT" => ENV.fetch("BUILD_OUT") { File.join(ROOT, "_dist", "drops") },
}
exec(env, RbConfig.ruby, File.join(ROOT, "kit", "build-drop.rb"), *ARGV)
