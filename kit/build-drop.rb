#!/usr/bin/env ruby
# build-drop: webext-actor を「降ってくる束(drop)」にする。
#
#   ruby scripts/build-drop.rb --uuid <uuid> --name <name> [--note "..."] <actor> [<actor>...]
#   (ふつうは registry の scripts/build.rb が env を揃えて呼ぶ。元は noraneko の kit/build-drop.rb。registry には kit.rb が写す)
#
# _dist/<actor>/ を xpi(= ただの zip)に固めて、_build/<name>/ に
# <actor>.xpi と manifest.json(uuid / name / version / sha256)を書く。あとは dl.f3liz.casa/drop/<uuid> に置くだけ
# (正体は uuid、name は札。about:nora:settings に uuid を入れると降ってくる。modules/Drops.sys.mts)。
#
# built-in と同じ id で profile に入るので:
# - version は built-in より大きく(<version>.<commit の yyyymmddHHMM>)。同じ commit なら同じ版。
# - parent.sys.mjs / child.sys.mjs は resource://noraneko-builtin/(= built-in の中身)ではなく、自分の xpi の
#   actor.mjs / content.js を読む(alias に書き換える)。
require "json"
require "digest"
require "fileutils"
require "tmpdir"
require "time"
require_relative "lib/drops_spec"

# 手元で組み直すたびに動く四つ目(build.rb --dev から DROP_DEV=1 で来る)。
#
# 同じ版のまま bytes だけ入れ替えても、その session では古い module が動く --
# parent/child.sys.mjs は ESM として URL で cache されていて、その URL
# (resource://noraneko-drop-<uuid>-<版>/)に版が入っているから。四つ目が動けば
# 別名も、profile の置き場も、棚の行も一緒に動くので、cache に当たらない。
# docs/TRAPS.md の「手元で見るとき」が、この四つ目で消える。
#
# 2026-01-01 からの秒。いま 8 桁で、2057 年まで 9 桁に収まる(WebExtension の版は
# 一つが 9 桁まで。前に commit の時刻を 12 桁で入れて、Firefox に毎回警告された)。
DEV_STAMP = ENV["DROP_DEV"].to_s.empty? ? nil : (Time.now.to_i - Time.utc(2026, 1, 1).to_i).to_s

uuid = nil
name = nil
note = nil
actors = []
args = ARGV.dup
until args.empty?
  a = args.shift
  case a
  when "--uuid" then uuid = args.shift
  when "--name" then name = args.shift
  when "--note" then note = args.shift
  else actors << a
  end
end
unless uuid&.match?(FelesBuild::DropsSpec::UUID_RE) && name&.match?(FelesBuild::DropsSpec::DROP_NAME_RE) && !actors.empty?
  warn "usage: build-drop.rb --uuid <uuid(小文字)> --name <name> [--note ...] <actor>..."
  exit 2
end

# 置き場。registry: BUILD_ROOT(git の repo。commit の時刻と source の由来)と BUILD_ACTORS(stage した webext-actors)を env で
root = ENV.fetch("BUILD_ROOT") { File.expand_path("../..", __dir__) }
actors_root = ENV.fetch("BUILD_ACTORS") { File.join(root, "browser-features/webext-actors") }
dist = File.join(actors_root, "_dist")
out = File.join(ENV.fetch("BUILD_OUT") { File.join(root, "_dist/drops") }, name)

# reproducible: 同じ commit から同じ bytes が出るように。日時は「今」でなく commit の時刻。
# zip の中の mtime も全部これに揃え、zip は TZ=UTC・ファイル一覧を sort して渡す(順も固定)。
#   git rev-parse HEAD      → いまの commit の sha(manifest の source.commit)
#   git log -1 --format=%ct → その commit の時刻(unix 秒)。版と mtime の元
commit = `git -C #{root} rev-parse HEAD 2>/dev/null`.strip
commit_time = `git -C #{root} log -1 --format=%ct 2>/dev/null`.strip.to_i
abort "git の commit が読めない(reproducible にできない)" if commit.empty? || commit_time.zero?

# mtime は分に丸める(zip の時刻は 2 秒刻みで、秒がずれると bytes が変わる。
# GitHub の PR は merge commit を checkout するので、秒違いの commit で同じ bytes を出すため)
commit_time = commit_time - (commit_time % 60)
ENV["TZ"] = "UTC"

FileUtils.rm_rf(out)
FileUtils.mkdir_p(out)

# ---- 絵 ----
# どちらも **xpi の中**に入る。Firefox が xpi の中の path で icon を指すのと同じ置きかたで、
# xpi の sha256 は manifest が持っているので、中に入れるだけで整合性がついてくる。
#
# icon はそれに加えて、**manifest の隣に一枚だけ置く**。棚の一覧は xpi を落とす前に絵を出したい
# ので、xpi の中への path では答えにならない。その一枚は manifest に sha256 を書いて、取ってきた
# 側が必ず照合する ── manifest には判が押してあるので、sha256 も判の内側にいる。
#
# 「外に取りに行かない」を privacy の話にはしない: 同じ dl から取るなら、manifest を取った時点で
# 相手は IP も UA も「どの drop を見たか」も知っている。効いているのは整合性のほう。
# (別のホストに置いたら、そこが新しく知ることになる。それはしない。)
ICON_MAX = 32 * 1024
ICON_PX = 96
SHOT_MAX = 512 * 1024
SHOT_COUNT = 3

# 中身を見て種類を決める(拡張子は名乗りでしかない)
def image_kind(path)
  b = File.binread(path, 16).to_s.b
  return "png" if b.start_with?("\x89PNG\r\n\x1a\n".b)
  return "jpeg" if b.start_with?("\xff\xd8\xff".b)
  return "webp" if b[0, 4] == "RIFF".b && b[8, 4] == "WEBP".b
  nil
end

# PNG の IHDR は 16 byte 目から width / height(big endian)
def png_size(path)
  b = File.binread(path, 24).to_s.b
  [b[16, 4].unpack1("N"), b[20, 4].unpack1("N")]
end

icon_path = File.join(actors_root, "icon.png")
icon = nil
if File.file?(icon_path)
  abort "icon.png は PNG で" unless image_kind(icon_path) == "png"
  abort "icon.png は #{ICON_MAX / 1024}KB まで(いまは #{File.size(icon_path)}B)" if File.size(icon_path) > ICON_MAX
  w, h = png_size(icon_path)
  abort "icon.png は #{ICON_PX}px 四方まで(いまは #{w}x#{h})" if w > ICON_PX || h > ICON_PX
  icon = { name: "icon.png", type: "image/png", size: File.size(icon_path),
           sha256: Digest::SHA256.file(icon_path).hexdigest }
  puts "icon: #{w}x#{h} #{icon[:size]}B #{icon[:sha256][0, 12]}"
end

shots_dir = File.join(actors_root, "shots")
shots = []
if File.directory?(shots_dir)
  found = Dir.glob(File.join(shots_dir, "*")).select { |f| File.file?(f) }.sort
  abort "shots/ は #{SHOT_COUNT} 枚まで(いまは #{found.size})" if found.size > SHOT_COUNT
  found.each do |f|
    kind = image_kind(f)
    abort "#{File.basename(f)}: PNG / JPEG / WebP だけ" unless kind
    abort "#{File.basename(f)}: #{SHOT_MAX / 1024}KB まで(いまは #{File.size(f)}B)" if File.size(f) > SHOT_MAX
    shots << { path: f, name: File.basename(f), type: "image/#{kind}", size: File.size(f) }
  end
  puts "shots: #{shots.map { |x| "#{x[:name]}(#{x[:size]}B)" }.join(", ")}" unless shots.empty?
end

# xpi の中の source/ と同じものを、zip を開かずに読める形でも置く(下の source.json)。
# 棚を組む側(noraneko.f3liz.casa)が、一枚ごとに xpi を落として解凍しなくて済むように。
source_files = []

entries = actors.map do |actor|
  src = File.join(dist, actor)
  manifest = JSON.parse(File.read(File.join(src, "manifest.json")))
  id = manifest.dig("browser_specific_settings", "gecko", "id")
  # 版は drop が名乗る semver そのもの。前は commit の時刻を四つ目に足していたが、
  # WebExtension の版は「一つが 9 桁まで」なので 202609081330 は長すぎて、Firefox が
  # 読むたびに警告していた。中身が変われば版を上げる約束(台帳の門)があるので、
  # 同じ版で違う bytes は出ない。
  version = manifest["version"]
  # 手元で組んだもの(--dev)には四つ目。lib は足さない -- dep の版は三つ組で
  # 読まれる約束(Drops.sys.mts の depDir、compat の解きかた)なので、そこは動かさない
  version = "#{version}.#{DEV_STAMP}" if DEV_STAMP && actor != "lib"
  file = "#{actor}.xpi"
  xpi = File.join(out, file)

  Dir.mktmpdir("nora-drop-") do |work|
    # _dist/<actor>/ の産物(manifest.json / actor.json / parent.sys.mjs / child.sys.mjs / actor.mjs / content.js)を作業場へ
    Dir.glob(File.join(src, "**", "*")).select { |f| File.file?(f) }.each do |f|
      rel = f.sub("#{src}/", "")
      FileUtils.mkdir_p(File.join(work, File.dirname(rel)))
      FileUtils.cp(f, File.join(work, rel))
    end
    # 絵は drop に一つぶん。最初の entry の xpi に入れて、どれに入っているかは manifest が覚える
    if actor == actors.first
      FileUtils.cp(icon_path, File.join(work, "icon.png")) if icon
      unless shots.empty?
        FileUtils.mkdir_p(File.join(work, "shots"))
        shots.each { |x| FileUtils.cp(x[:path], File.join(work, "shots", x[:name])) }
      end
    end

    # source を同梱する(入れる本人が読めるように。build された bytes が自分の source を持ち歩く)
    src_dir = actors_root
    FileUtils.mkdir_p(File.join(work, "source"))
    # lib の ops/(先に読ませる .tsubaki)は actor の木の外に置かれるので、名指しで足す
    lib_ops = actor == "lib" ? Dir.glob(File.join(src_dir, "ops", "**", "*")) : []
    # wasm/ is a build product, not source; it is in the xpi already (top level), not in source/
    # 写す順は**変えない**。ここを sort すると zip に入る並びが変わって、中身が同じなのに
    # xpi の sha256 が変わる。並べたいのは source.json に載せる一覧のほうなので、
    # そちらだけ sort する(source.json を足したときに一度、両方まとめて sort してしまった)
    mine = Dir.glob(File.join(src_dir, actor, "**", "*")).select { |f| File.file?(f) && !f.start_with?(File.join(src_dir, actor, "wasm") + "/") } + lib_ops
    # `_shared/` のうち、**この drop に本当に関わっているもの**だけ。二つの見かた:
    #   - この drop の source が名指ししている(`../_shared/defineActor.ts`)。型だけでも、
    #     読む人はその file を開くので入れる
    #   - 束に入った(rolldown が `//#region _shared/<file>` と書く)
    # 殻が lib に行ったので、`contentRuntime.ts` も `io.ts` も、もう drop の bytes には
    # 入らない。ambient な `xul.d.ts` はどちらにも出てこない -- 名指しされず、束にも
    # 入らないものが 8KB 残っていても、それは証拠ではなく荷物になる
    named = mine.select { |f| f.end_with?(".ts", ".tsx") }
                .flat_map { |f| File.read(f).scan(%r{\.\./_shared/([\w.-]+\.ts)}).flatten }
    bundled = Dir.glob(File.join(work, "*.{js,mjs}"))
                 .flat_map { |f| File.read(f).scan(%r{//#region _shared/([\w.-]+\.ts)}).flatten }
    own = mine + (named + bundled).uniq.sort.map { |n| File.join(src_dir, "_shared", n) }.select { |f| File.file?(f) }
    # 殻が守っている表そのもの。これが読めないと、殻のコードだけ読めても
    # 「何を断るのか」が分からない。**読む source を同梱している drop にだけ**入れる ──
    # 殻が lib(std-actor)に引っ越したので、表もそちらに付いていく。読まない drop に
    # 18KB の表だけが残っても、それは証拠ではなく荷物になる
    # 綴りを一度変えて(`from "abi"` → `from "../abi.json"`)、この行を直し忘れた。
    # 見るのは **file の名前**にする -- import の書きかたが変わっても、読むものは同じなので
    reads_abi = own.any? { |f| f.end_with?(".ts") && File.read(f).include?("abi.json") }
    to_copy = own + [File.join(src_dir, "abi.json")].select { |f| reads_abi && File.file?(f) }
    to_copy.each do |f|
      rel = f.sub("#{src_dir}/", "")
      FileUtils.mkdir_p(File.join(work, "source", File.dirname(rel)))
      FileUtils.cp(f, File.join(work, "source", rel))
    end
    # 開かなくても読める形(下の source.json)。読めない bytes は名前と大きさだけ言う —
    # 出せない振りをするより、出せないと言うほうが正直
    to_copy.sort.each do |f|
      raw = File.binread(f)
      text = raw.dup.force_encoding("UTF-8")
      source_files << { path: f.sub("#{src_dir}/", ""), text: (text.valid_encoding? && !text.include?("\u0000") ? text : nil), bytes: raw.bytesize }
    end

    # manifest.json: 版と名前を drop 用に
    manifest["version"] = version
    manifest["name"] = "#{manifest["name"]} (drop #{name})"
    File.write(File.join(work, "manifest.json"), JSON.pretty_generate(manifest))

    # parent.sys.mjs / child.sys.mjs: built-in の resource:// ではなく、この xpi の actor.mjs / content.js を読む。
    # importESModule は jar:file: を信用しない("System modules must be loaded from a trusted scheme")。
    # 入れる側(modules/Drops.sys.mts)が resource://<alias>/ を xpi の root に張るので、ここではその URL に書き換えるだけ。
    # alias の規則は noraneko の spec/drops.json(lib/drops_spec.rb はそこから生成)。入れる側も同じものを読む
    res_alias = FelesBuild::DropsSpec.drop_alias(uuid, version)
    # lib(lib.js / wasm/ だけ。actor は無い)には親も子も無い
    %w[parent.sys.mjs child.sys.mjs].select { |f| File.file?(File.join(work, f)) }.each do |f|
      src_text = File.read(File.join(work, f))
      patched = src_text.gsub(%r{resource://noraneko-builtin/[^/"]+/}, "resource://#{res_alias}/")
      abort "#{actor}: #{f} に resource://noraneko-builtin/ が無い" if patched == src_text
      File.write(File.join(work, f), patched)
    end

    Dir.chdir(work) do
      files = Dir.glob("**/*", File::FNM_DOTMATCH).select { |f| File.file?(f) }.sort
      # wasm/ holds the Tsubaki glue: a build product (like the .wasm beside it), not the drop's own JS
      js = files.select { |f| f.end_with?(".js", ".mjs") && !f.start_with?("wasm/") }

      # syntax check: 固める前に読めるか。壊れた印を入れて一日溶かした
      #   node --check <js> → parse だけ(deno check は .js でも JSDoc の import('./x') を型として追い、
      #   同梱した preact の source で転ぶ)。読めない JS があれば exit 1
      #   .json は JSON.parse
      js.each { |f| system("node", "--check", f) or abort "#{actor}: syntax check failed (node --check #{f})" }

      # minify 禁止: 人が読めない JS は drop にしない(一行が長すぎるものは minify と見なす)
      js.each do |f|
        long = File.foreach(f).find { |l| l.length > 400 }
        abort "#{actor}: #{f} looks minified (line > 400 chars). drop の JS は読める形で" if long
      end
      files.select { |f| f.end_with?(".json") }.each do |f|
        JSON.parse(File.read(f)) rescue abort("#{actor}: #{f} is not valid JSON")
      end

      # 権限と mtime を揃える(umask や今の時刻が bytes に混ざらないように)
      Dir.glob("**/*", File::FNM_DOTMATCH).each do |f|
        next if f.end_with?("/.", "/..") || f == "." || f == ".."
        File.chmod(File.directory?(f) ? 0o755 : 0o644, f)
        File.utime(commit_time, commit_time, f)
      end

      # zip -q -X -D <xpi> <files...>(sort 済の一覧を、この順で):
      #   -X = uid/gid などの extra field を入れない、-D = dir の entry を入れない。どちらも bytes を揺らさないため
      #   xpi は拡張子が違うだけの zip。unzip -l で中が見える
      system("zip", "-q", "-X", "-D", xpi, *files) or abort "zip failed: #{actor}"
    end
  end

  size = File.size(xpi)
  sha256 = Digest::SHA256.file(xpi).hexdigest
  puts "#{actor}: #{id} #{version} #{file} #{size}B"
  entry = { id: id, name: actor, version: version, file: file, sha256: sha256, size: size }
  entry[:kind] = "lib" if actor == "lib"
  entry
end

# drop.json(registry の build.rb が stage に置く): lib かどうかと、解決した deps
drop_json = File.join(actors_root, "drop.json")
drop_info = File.file?(drop_json) ? JSON.parse(File.read(drop_json)) : {}

# xpi の中の source/ と同じ中身を、開かずに読める一枚に。manifest が sha256 を名指しするので、
# 取ってきた側はそれで照合できる(xpi や絵とまったく同じ規則)
source_json = nil
unless source_files.empty?
  body = JSON.pretty_generate({ uuid: uuid, name: name, files: source_files }) + "\n"
  File.write(File.join(out, "source.json"), body)
  source_json = { file: "source.json", type: "application/json", size: body.bytesize,
                  sha256: Digest::SHA256.hexdigest(body) }
  puts "source: #{source_files.size} files #{body.bytesize}B #{source_json[:sha256][0, 12]}"
  puts "→ #{out}/source.json"
end

# manifest.json: どの repo の、どの commit の、どの path から build したか(git remote get-url origin が repo)
source = {
  repo: `git -C #{root} remote get-url origin 2>/dev/null`.strip.sub(/\.git\z/, ""),
  commit: commit,
  commit_time: Time.at(commit_time).utc.iso8601,
  path: ENV.fetch("BUILD_SOURCE_PATH", "browser-features/webext-actors"),
}
File.write(File.join(out, "manifest.json"),
           JSON.pretty_generate({
             uuid: uuid, name: name, note: note, source: source, entries: entries,
             # file = manifest の隣(dl の /drop/<uuid>/icon.png)。棚はこれを読んで sha256 で照合する。
             # in = 同じ bytes を持っている xpi。落としたあとはそちらから読める
             icon: icon && { file: icon[:name], type: icon[:type], size: icon[:size],
                             sha256: icon[:sha256], in: entries.first[:file] },
             # xpi の中の source/ と同じもの、開かずに読める形。中身は同じ、道が二つ
             sources: source_json && source_json.merge(in: entries.first[:file]),
             shots: shots.empty? ? nil : shots.map { |x| { file: "shots/#{x[:name]}", type: x[:type], size: x[:size], in: entries.first[:file] } },
             lib: drop_info["lib"] ? true : nil,
             deps: (drop_info["deps"] || []).empty? ? nil : drop_info["deps"],
           }.compact) + "\n")
# 棚のための一枚。manifest が sha256 を持っているので、取ってきた側はそれで照合できる
if icon
  FileUtils.cp(icon_path, File.join(out, icon[:name]))
  puts "→ #{out}/#{icon[:name]}"
end
puts "→ #{out}/manifest.json"
