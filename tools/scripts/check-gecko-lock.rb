#!/usr/bin/env ruby
# SPDX-License-Identifier: MPL-2.0
#
# gecko.lock に書いた三つの錨(runtime、素の Firefox、tabbrowser の照合)が、
# どれだけ開いているかを言う。
#
#   npm run check:gecko              # = ruby tools/scripts/check-gecko-lock.rb
#   npm run check:gecko -- --strict     # 言うことがあれば 1 で終わる
#   npm run check:gecko -- --remote     # runtime の main が lock より先に進んでいないかも見る(網が要る)
#
# 既定では言うだけで落とさない。いまは差があるのが本当の姿なので、それを毎回見えるようにするのが先。

require_relative "../lib/gecko_lock"

include FelesBuild

ROOT = File.expand_path("../..", __dir__)
TABBROWSER = File.join(ROOT, "browser-features/chrome/features/tabbrowser")
strict = ARGV.include?("--strict")
remote = ARGV.include?("--remote")

begin
  lock = GeckoLock.load
  runtime = GeckoLock.fetch("runtime", "gecko")
  commit = GeckoLock.fetch("runtime", "commit")
  repo = GeckoLock.fetch("runtime", "repo")
  stock = GeckoLock.fetch("stock", "firefox")
  pin = GeckoLock.fetch("tabbrowser", "pin")
  verified = GeckoLock.fetch("tabbrowser", "verified")
  max_gap = lock.dig("check", "max_gap") || 2
rescue GeckoLock::Error => e
  warn e.message
  exit 2
end

notes = []
say = lambda do |msg|
  notes << msg
  puts ENV["GITHUB_ACTIONS"] ? "::warning file=gecko.lock::#{msg}" : "  ! #{msg}"
end

pretty = ->(tag) { GeckoLock.version_of(tag).join(".") }

puts "gecko.lock"
puts "  runtime     #{runtime}  (#{repo}@#{commit[0, 10]})"
puts "  stock       #{stock}"
puts "  tabbrowser  verified #{pretty.(verified)}, unstamped from #{pretty.(pin)}"

# 1. runtime と、tabbrowser を最後に通した版の開き
gap = GeckoLock.major(runtime) - GeckoLock.major(verified)
if gap > max_gap
  say.("runtime #{runtime} と tabbrowser の照合 #{pretty.(verified)} が major で #{gap} 開いている(max_gap #{max_gap})。" \
       "新しい runtime で tabbrowser の試験を回して、通ったら [tabbrowser] verified を上げる")
end

# 2. 素の Firefox が runtime より新しいことは無いはず(dev の代わりなので)
if (GeckoLock.version_of(stock) <=> GeckoLock.version_of(runtime)) == 1
  say.("素の Firefox #{stock} が runtime #{runtime} より新しい")
end

# 3. 刻印に、verified より新しい tag があれば、lock のほうが古い
stamps = Dir[File.join(TABBROWSER, "**/*.ts")].flat_map do |f|
  File.read(f, encoding: "UTF-8").scan(%r{// upstream: \S+@\S+ (FIREFOX_\w+_RELEASE)}).flatten
end
newest = stamps.max_by { |t| GeckoLock.version_of(t) }
if newest && (GeckoLock.version_of(newest) <=> GeckoLock.version_of(verified)) == 1
  say.("刻印に #{newest} がある。[tabbrowser] verified(#{verified})を上げ忘れていないか")
end
puts "  stamps      #{stamps.size} 個、いちばん新しいのは #{newest ? pretty.(newest) : '無し'}"

# 4. (--remote) runtime の main が lock より進んでいないか
if remote
  require "net/http"
  url = URI("https://raw.githubusercontent.com/#{repo}/main/browser/config/version.txt")
  begin
    res = Net::HTTP.get_response(url)
    if res.is_a?(Net::HTTPSuccess)
      head = res.body.strip
      puts "  runtime main #{head}"
      if (GeckoLock.version_of(head) <=> GeckoLock.version_of(runtime)) == 1
        say.("runtime の main は #{head} に進んでいる(lock は #{runtime})")
      end
    else
      say.("runtime の main の版が取れなかった: HTTP #{res.code}")
    end
  rescue StandardError => e
    say.("runtime の main の版が取れなかった: #{e.class}: #{e.message}")
  end
end

puts notes.empty? ? "ok: 錨はそろっている" : "#{notes.size} つ言うことがある"
exit(strict && !notes.empty? ? 1 : 0)
