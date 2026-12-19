#!/usr/bin/env ruby
# SPDX-License-Identifier: MPL-2.0
#
# いま手元にある runtime(feles-build が dl.f3liz.casa から取ったもの)が何かを言い、
# 試験が通っていれば gecko.lock をそれに合わせて書き換える。.github/workflows/follow-runtime.yml が使う。
#
#   ruby tools/scripts/follow-runtime.rb info                         # 版と commit を JSON で
#   ruby tools/scripts/follow-runtime.rb bump _dist/headless/result.json
#
# bump が書くのは:
#   - [runtime] gecko と commit(試験が全部通ったとき)
#   - [tabbrowser] verified(全部の試験に控え(expect/)があって、それと一致したときだけ。
#     控えの無い試験は「動いた」しか言えないので、照合したとは書かない)
# GITHUB_OUTPUT があれば changed / gecko / commit / verified をそこにも書く。

require "json"
require_relative "../lib/defines"
require_relative "../lib/gecko_lock"
require_relative "../lib/utils"

include FelesBuild

DL = "https://dl.f3liz.casa/noraneko-runtime"

def ini_value(path, key)
  File.exist?(path) ? File.read(path, encoding: "UTF-8")[/^#{key}=(.+)$/, 1]&.strip : nil
end

def runtime_info
  bin = Defines::BIN_DIR
  gecko = ini_value(File.join(bin, "platform.ini"), "Milestone") ||
          ini_value(File.join(bin, "application.ini"), "Version")
  abort "runtime の版が読めない(#{bin} に platform.ini が無い)。先に feles-build prepare" unless gecko

  # artifact の build には SourceStamp が無い。dl の latest が指す先(…/<commit 10 桁>/<file>)から辿る
  target = Defines::PLATFORM == :darwin ? "macos-#{Defines::ARCH}" : "linux-#{Defines::ARCH}"
  r = Utils.run_checked("curl", "-sIL", "-o", File::NULL, "-w", "%{url_effective}", "#{DL}/latest/#{target}")
  sha10 = r[:stdout][%r{/(\h{10})/[^/]+\z}, 1]
  commit = nil
  if sha10
    repo = GeckoLock.fetch("runtime", "repo")
    c = Utils.run_checked("gh", "api", "repos/#{repo}/commits/#{sha10}", "--jq", ".sha")
    commit = c[:stdout].strip if c[:success] && c[:stdout].strip.match?(/\A\h{40}\z/)
  end
  { "gecko" => gecko, "target" => target, "sha10" => sha10, "commit" => commit }
end

def output(pairs)
  path = ENV["GITHUB_OUTPUT"] or return
  File.write(path, pairs.map { |k, v| "#{k}=#{v}\n" }.join, mode: "a")
end

case ARGV.shift
when "info"
  puts JSON.pretty_generate(runtime_info)
when "bump"
  result_path = ARGV.shift or abort "bump <result.json>"
  result = JSON.parse(File.read(result_path, encoding: "UTF-8"))
  info = runtime_info
  lock = GeckoLock.load

  unless result["passed"]
    puts "試験が通っていないので gecko.lock は触らない"
    output("changed" => "false")
    exit 0
  end
  abort "runtime の commit が辿れなかった(dl の latest: #{info['sha10'].inspect})" unless info["commit"]

  text = File.read(GeckoLock::PATH, encoding: "UTF-8")
  text = GeckoLock.set(text, "runtime", "gecko", info["gecko"])
  text = GeckoLock.set(text, "runtime", "commit", info["commit"])
  verified = lock.dig("tabbrowser", "verified")
  if result["all_checked"]
    verified = GeckoLock.release_tag(info["gecko"])
    text = GeckoLock.set(text, "tabbrowser", "verified", verified)
  end

  changed = text != File.read(GeckoLock::PATH, encoding: "UTF-8")
  File.write(GeckoLock::PATH, text) if changed
  puts changed ? "gecko.lock: runtime #{info['gecko']} @#{info['commit'][0, 10]}, verified #{verified}" : "gecko.lock はもう合っている"
  output("changed" => changed.to_s, "gecko" => info["gecko"], "commit" => info["commit"], "verified" => verified)
else
  abort "usage: follow-runtime.rb info | bump <result.json>"
end
