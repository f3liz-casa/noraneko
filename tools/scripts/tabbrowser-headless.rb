#!/usr/bin/env ruby
# SPDX-License-Identifier: MPL-2.0
#
# tabbrowser の headless 試験(features/tabbrowser/tests/headless)を、人の手なしで一周させる。
# HANDOFF.md の「動かし方」を、そのまま一本の script にしたもの。
#
#   npm run feles-build -- prepare stage          # 先に、建てて omni を結ぶ
#   npm run test:tabbrowser                    # = ruby tools/scripts/tabbrowser-headless.rb
#   npm run test:tabbrowser -- --only listener.js
#   npm run test:tabbrowser -- --port             # 前の写し(gecko-compat)で(docs/decisions/0013)
#   npm run test:tabbrowser -- --bin _dist/package/noraneko/noraneko   # 配る形(feles-build pack)で
#   npm run test:tabbrowser -- --record           # 出た値を tests/headless/expect/ に控える
#
# 一つの試験ごとに、まっさらな profile で起こし直す(前の試験のタブが残ると数が合わない)。
#
# 何をもって「通った」とするか:
#   - 試験の script が投げずに値を返したこと
#   - listener.js: gBrowser が TabbrowserCompat に乗っ取られていること(これが崩れたら全部が嘘になる)
#   - tests/headless/expect/<名前>.json があれば、そこに書いた鍵がすべて同じ値であること
#     (書いていない鍵は見ない。panel の id のように毎回変わるものは、控えから消しておけばいい)
#   - noraneko の chrome:// / resource:// で JavaScript error が出ていないこと
# 結果は --out(既定 _dist/headless)に、試験ごとの値と browser の log を置く。

require "fileutils"
require "json"
require "socket"
require "timeout"
require_relative "../lib/defines"
require_relative "../lib/dev_env_manager"

include FelesBuild

HEADLESS = Defines.in_root("browser-features/chrome/features/tabbrowser/tests/headless")
EXPECT = File.join(HEADLESS, "expect")
# HANDOFF.md の表の順(上ほど土台)
TESTS = %w[listener.js marionette-select.py lazy-remoteness.js insert-move-pin-hide.js groups-multiselect.js mirror.js restore-and-first-tab.js move-to-window.js sharing-indicator.js].freeze

# tabbrowser の上に乗る機能の試験。自分の中で値を確かめて、合わなければ投げる
FEATURES = Defines.in_root("browser-features/chrome/features")
FEATURE_TESTS = {
  "site-accounts.js" => File.join(FEATURES, "site-accounts/tests/headless/site-accounts.js"),
  "tab-menu-labels.js" => File.join(HEADLESS, "tab-menu-labels.js"),
  "desk.js" => File.join(FEATURES, "desk/tests/headless/desk.js"),
  "web-apps.js" => File.join(FEATURES, "web-apps/tests/headless/web-apps.js"),
  "trackpad.js" => File.join(FEATURES, "trackpad/tests/headless/trackpad.js"),
  "demo.js" => File.join(FEATURES, "demo/tests/headless/demo.js"),
  "demo-stop.js" => File.join(FEATURES, "demo/tests/headless/demo-stop.js"),
  "demo-sample.js" => File.join(FEATURES, "demo/tests/headless/demo-sample.js"),
  "demo-desk.js" => File.join(FEATURES, "demo/tests/headless/demo-desk.js"),
  "second-window.js" => Defines.in_root("browser-features/chrome/tests/headless/second-window.js"),
  "one-away.js" => Defines.in_root("browser-features/chrome/tests/headless/one-away.js"),
  "resting.js" => Defines.in_root("browser-features/modules/test/headless/resting.js"),
  "vertical-strip.js" => File.join(FEATURES, "desk/tests/headless/vertical-strip.js"),
  "sidebar.js" => Defines.in_root("browser-features/modules/test/headless/sidebar.js"),
  "sidebar-old-profile.js" => Defines.in_root("browser-features/modules/test/headless/sidebar-old-profile.js"),
  "quiet.js" => Defines.in_root("browser-features/modules/test/headless/quiet.js"),
  "quiet-old-profile.js" => Defines.in_root("browser-features/modules/test/headless/quiet-old-profile.js"),
  "same-answer.js" => File.join(FEATURES, "same-answer/tests/headless/same-answer.js"),
  "app-menu.js" => File.join(FEATURES, "app-menu/tests/headless/app-menu.js"),
  "pip.js" => File.join(FEATURES, "pip/tests/headless/pip.js"),
  "settings-door.js" => File.join(FEATURES, "settings-door/tests/headless/settings-door.js"),
  "settings-chapters.js" => Defines.in_root("browser-features/settings/test/headless/chapters.js"),
  "settings-rail.js" => Defines.in_root("browser-features/settings/test/headless/rail.js"),
  "settings-find.js" => Defines.in_root("browser-features/settings/test/headless/find.js"),
  "about-preferences.js" => Defines.in_root("browser-features/settings/test/headless/about-preferences.js"),
  "newtab.js" => Defines.in_root("browser-features/pages-newtab/test/headless/newtab.js")
}.freeze
# 写し(gecko-compat)の中身を見る試験。--port のときだけ回す
PORT_ONLY = %w[listener.js].freeze

def flag(name) = ARGV.include?(name)
def opt(name, default = nil)
  i = ARGV.index(name)
  i ? ARGV[i + 1] : default
end

out_dir = File.expand_path(opt("--out", Defines.in_root("_dist", "headless")))
only = opt("--only")
record = flag("--record")
settle = Integer(ENV.fetch("HEADLESS_SETTLE", "5"))
native = !flag("--port")
tests = only ? [only] : TESTS + FEATURE_TESTS.keys
tests -= PORT_ONLY if native
exe = File.expand_path(opt("--bin", Defines::BIN_PATH_EXE))

abort "browser が無い: #{exe}\n先に `npm run feles-build -- prepare stage`" unless File.exist?(exe)
FileUtils.mkdir_p(out_dir)

def free_port
  s = TCPServer.new("127.0.0.1", 0)
  s.addr[1]
ensure
  s&.close
end

def wait_port(port, seconds)
  Timeout.timeout(seconds) do
    loop do
      TCPSocket.new("127.0.0.1", port).close
      return true
    rescue Errno::ECONNREFUSED, Errno::ECONNRESET
      sleep 0.5
    end
  end
rescue Timeout::Error
  false
end

def stop(pid)
  Process.kill("TERM", -pid)
  Timeout.timeout(20) { Process.wait(pid) }
rescue Errno::ESRCH, Errno::ECHILD
  nil
rescue Timeout::Error
  # 親を -9 で落とすと子が孤児になって profile の錠が残る(HANDOFF.md)。group ごと落とす
  Process.kill("KILL", -pid) rescue nil
  Process.wait(pid) rescue nil
end

# 値は JSON.stringify の字であることが多い。字なら、もう一度ほどく
def decode(text)
  v = JSON.parse(text)
  v = JSON.parse(v) if v.is_a?(String) && v.lstrip.start_with?("{", "[")
  v
rescue JSON::ParserError
  nil
end

# 控えに書いた鍵だけ比べる(入れ子も同じ)。違いを "a.b: 控え → 今" の行で返す
def diff(expected, actual, path = "")
  case expected
  when Hash
    return ["#{path.empty? ? '(全体)' : path}: 控えは object、今は #{actual.class}"] unless actual.is_a?(Hash)
    expected.flat_map { |k, v| diff(v, actual[k], path.empty? ? k : "#{path}.#{k}") }
  else
    expected == actual ? [] : ["#{path}: #{expected.inspect} → #{actual.inspect}"]
  end
end

results = tests.map do |name|
  src = FEATURE_TESTS.fetch(name) { File.join(HEADLESS, name) }
  abort "試験が無い: #{src}" unless File.exist?(src)
  base = File.basename(name, ".*")
  profile = File.join(out_dir, "profiles", base)
  FileUtils.rm_rf(profile)
  port = free_port
  DevEnvManager.save_prefs(profile)
  File.write(File.join(profile, "user.js"), <<~JS, mode: "a")
    user_pref("marionette.port", #{port});
    user_pref("browser.shell.checkDefaultBrowser", false);
    user_pref("browser.aboutwelcome.enabled", false);
    user_pref("datareporting.policy.dataSubmissionEnabled", false);
    user_pref("noraneko.tabbrowser.port", #{!native});
  JS
  # 試験の頭に `// pref <名前> <JSON の値>` とあれば、その値のある profile で起こす
  # `// env <名前> <値>` なら、その環境変数で(困ったときの起動は、環境変数で頼む)
  head = File.readlines(src, encoding: "UTF-8")
  own = head.filter_map { |l| l[%r{\A// pref (\S+ .+)}, 1]&.split(" ", 2) }
  own_env = head.filter_map { |l| l[%r{\A// env (\S+ \S+)}, 1]&.split(" ", 2) }.to_h
  File.write(File.join(profile, "user.js"), own.map { |k, v| "user_pref(#{k.to_json}, #{v.strip});\n" }.join, mode: "a")

  log = File.join(out_dir, "#{base}.browser.log")
  # 162 から --remote-allow-system-access は command line では効かず、env で渡す。古い版のために旗も残す
  # XDG_DATA_HOME: アプリの登録(web-apps.js)が、試す人の本物のアプリ一覧に書かれないように、profile の中へ
  env = { "MOZ_HEADLESS" => "1", "MOZ_MARIONETTE" => "1", "MOZ_REMOTE_ALLOW_SYSTEM_ACCESS" => "1",
          "XDG_DATA_HOME" => File.join(File.expand_path(profile), "xdg-data"), **own_env }
  pid = Process.spawn(env, exe, "--profile", profile, "--remote-allow-system-access",
                      out: log, err: [:child, :out], pgroup: true)
  puts "== #{name} (pid #{pid}, marionette #{port})"

  r = { name: name, problems: [] }
  begin
    unless wait_port(port, 120)
      r[:problems] << "marionette が 120 秒で立たなかった"
      next r
    end
    sleep settle # 窓と gBrowser の乗っ取りが済むまで(HANDOFF は 16 秒。port が立ってからなので短くてよい)

    cmd = name.end_with?(".py") ? ["python3", src] : ["python3", File.join(HEADLESS, "marionette-eval.py")]
    rd, wr = IO.pipe
    child = Process.spawn({ "MPORT" => port.to_s }, *cmd,
                          in: (name.end_with?(".js") ? src : File::NULL), out: wr, err: wr)
    wr.close
    text = rd.read
    _, status = Process.wait2(child)
    File.write(File.join(out_dir, "#{base}.out.json"), text)
    r[:value] = decode(text[/[\[{"].*/m].to_s)

    r[:problems] << "script が終わりかたを誤った(exit #{status.exitstatus}): #{text.lines.last(3).join.strip}" unless status.success?
    r[:problems] << "値が JSON として読めない" if status.success? && r[:value].nil?
    # marionette-select.py のように、段ごとに catch して "ERR …" の字にして返す試験がある。投げなくても落ちている
    caught = []
    walk = lambda do |v, path|
      case v
      when Hash then v.each { |k, x| walk.(x, path.empty? ? k : "#{path}.#{k}") }
      when Array then v.each_with_index { |x, i| walk.(x, "#{path}[#{i}]") }
      when String then caught << "#{path}: #{v.lines.first.strip}" if v.start_with?("ERR ")
      end
    end
    walk.(r[:value], "")
    r[:problems].concat(caught.first(5).map { |c| "段の中で投げた: #{c}" })
  ensure
    stop(pid)
  end

  if name == "listener.js" && r[:value].is_a?(Hash) && r[:value]["compatIsGBrowser"] != "TabbrowserCompat"
    r[:problems] << "gBrowser が TabbrowserCompat ではない: #{r[:value]['compatIsGBrowser'].inspect}"
  end

  expect_file = File.join(EXPECT, "#{base}.json")
  if record && !r[:value].nil?
    FileUtils.mkdir_p(EXPECT)
    File.write(expect_file, JSON.pretty_generate(r[:value]) + "\n")
    puts "   控えた: #{expect_file}"
  elsif File.exist?(expect_file) && !r[:value].nil?
    r[:checked] = true
    r[:problems].concat(diff(JSON.parse(File.read(expect_file, encoding: "UTF-8")), r[:value]))
  end

  lines = File.exist?(log) ? File.read(log, encoding: "UTF-8", invalid: :replace).lines : []
  errors = lines.grep(/JavaScript error:.*(chrome|resource):\/\/noraneko/)
  r[:problems].concat(errors.first(5).map { |l| "browser: #{l.strip}" })
  # 落ちたときは、browser が console に出した error を添える(CI の log だけで原因まで辿れるように)。
  # compat は投げた例外を console.error で出してから null を返すことがある(addTab の catch)
  unless r[:problems].empty?
    noise = /newtab file|GFX|telemetry|remote-settings|NetworkError/i
    r[:console] = lines.grep(/console\.error|JavaScript error|Exception/).reject { |l| l.match?(noise) }.first(8).map(&:strip)
  end
  r
end

lines = results.map do |r|
  mark = r[:problems].empty? ? "ok" : "NG"
  how = r[:checked] ? "控えと比べた" : "控え無し(動くかだけ)"
  ["#{mark}  #{r[:name]}  (#{how})", *r[:problems].map { |p| "      #{p}" },
   *Array(r[:console]).map { |c| "      | #{c[0, 400]}" }]
end.flatten

puts "", *lines
if (summary = ENV["GITHUB_STEP_SUMMARY"])
  File.write(summary, "### tabbrowser headless (#{File.basename(exe)})\n```\n#{lines.join("\n")}\n```\n", mode: "a")
end

failed = results.reject { |r| r[:problems].empty? }
all_checked = results.all? { |r| r[:checked] }
File.write(File.join(out_dir, "result.json"), JSON.pretty_generate(
  passed: failed.empty?, all_checked: all_checked, tests: results.map { |r| { name: r[:name], problems: r[:problems], checked: !!r[:checked] } }
))
exit(failed.empty? ? 0 : 1)
