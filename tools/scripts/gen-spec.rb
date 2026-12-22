#!/usr/bin/env ruby
# SPDX-License-Identifier: MPL-2.0
#
# spec/drops.json から、TS と Ruby の写しを書く(Drops 設計案の段階 3。docs/decisions/0005)。
#
#   deno task spec:gen            # 書き直す
#   deno task spec:gen --check    # 書き直すと変わるなら 1 で終わる(test:tools に入っている)
#
# 書く先(どれも手で直さない。頭にそう書いてある):
#   browser-features/modules/modules/drops/spec.sys.mts   入れる側(resource://noraneko/modules/drops/spec.sys.mjs)
#   kit/webext-actors/_shared/spec.gen.ts                 kit(drop を作る build.ts。registry が版で借りる)
#   kit/lib/drops_spec.rb                                 kit(build-drop.rb。tools/scripts/build-drop.rb も読む)
#   browser-features/webext-actors/_shared/spec.gen.ts    内蔵の actor の build.ts(段階 5 で kit に合流する)
# 型(DropManifest など)は spec/types.ts に TS のまま置き、両側が import type で読む。

require "json"

ROOT = File.expand_path("../..", __dir__)
SPEC = File.join(ROOT, "spec", "drops.json")

spec = JSON.parse(File.read(SPEC, encoding: "UTF-8"))
version = spec.fetch("spec")
names = spec.fetch("names")
al = spec.fetch("alias")
san = al.fetch("sanitize")

# 正規表現の中身は、TS の /…/ と Ruby の /…/ の両方にそのまま置けるものだけ
(names.values.map { |n| n.fetch("pattern") } + [san.fetch("pattern")]).each do |pat|
  abort "spec の pattern に / は書けない: #{pat}" if pat.include?("/")
  Regexp.new(pat) # 読めない形ならここで落ちる
end

const = ->(key) { "#{key.upcase}_NAME_RE".sub("UUID_NAME_RE", "UUID_RE").sub("SEMVER_NAME_RE", "SEMVER_RE") }
ts_flags = "g#{san['ignore_case'] ? 'i' : ''}"
rb_flags = san["ignore_case"] ? "i" : ""
lower_ts = san["lowercase"] ? ".toLowerCase()" : ""
lower_rb = san["lowercase"] ? ".downcase" : ""

head = ->(c) { "#{c} このファイルは tools/scripts/gen-spec.rb が spec/drops.json から書いた。手で直さず、元を直して `deno task spec:gen`\n" }

ts = +""
ts << "// SPDX-License-Identifier: MPL-2.0\n"
ts << head.("//")
ts << "\n/** spec/drops.json の版。足すのは minor、変えるのは major */\n"
ts << "export const SPEC_VERSION = #{version.to_json};\n\n"
names.each do |key, n|
  ts << "/** #{n['note']} */\n"
  ts << "export const #{const.(key)} = /^#{n['pattern']}$/;\n"
end
ts << "\n/** #{al['note']} */\n"
ts << "const sanitize = (s: string): string => s.replace(/#{san['pattern']}/#{ts_flags}, #{san['with'].to_json})#{lower_ts};\n"
%w[drop dep].each do |kind|
  a = al.fetch(kind)
  ts << "/** #{a['note']} */\n"
  ts << "export const #{kind}Alias = (uuid: string, version: string): string => sanitize(`#{a['prefix']}${uuid}-${version}`);\n"
end

rb = +""
rb << "# SPDX-License-Identifier: MPL-2.0\n"
rb << head.("#")
rb << "\nmodule FelesBuild\n  module DropsSpec\n"
rb << "    SPEC_VERSION = #{version.to_json}\n\n"
names.each do |key, n|
  rb << "    # #{n['note']}\n"
  rb << "    #{const.(key)} = /\\A#{n['pattern']}\\z/\n"
end
rb << "\n    # #{al['note']}\n"
rb << "    def self.sanitize(s) = s.gsub(/#{san['pattern']}/#{rb_flags}, #{san['with'].to_json})#{lower_rb}\n"
%w[drop dep].each do |kind|
  a = al.fetch(kind)
  rb << "\n    # #{a['note']}\n"
  rb << "    def self.#{kind}_alias(uuid, version) = sanitize(\"#{a['prefix']}\#{uuid}-\#{version}\")\n"
end
rb << "  end\nend\n"

targets = {
  "browser-features/modules/modules/drops/spec.sys.mts" => ts,
  "kit/webext-actors/_shared/spec.gen.ts" => ts,
  "browser-features/webext-actors/_shared/spec.gen.ts" => ts,
  "kit/lib/drops_spec.rb" => rb,
}

check = ARGV.include?("--check")
stale = targets.reject { |rel, body| File.exist?(File.join(ROOT, rel)) && File.read(File.join(ROOT, rel), encoding: "UTF-8") == body }.keys
if check
  if stale.empty?
    puts "spec: 写しは spec/drops.json と揃っている(#{targets.size} 枚)"
  else
    warn "spec: 古い写し: #{stale.join(', ')}。`deno task spec:gen` で書き直して commit を"
    exit 1
  end
else
  stale.each do |rel|
    File.write(File.join(ROOT, rel), targets[rel])
    puts "wrote #{rel}"
  end
  puts "spec: 変わらず" if stale.empty?
end
