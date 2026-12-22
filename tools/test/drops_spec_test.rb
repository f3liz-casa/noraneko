# SPDX-License-Identifier: MPL-2.0
# spec/drops.json の examples を、生成された Ruby(kit/lib/drops_spec.rb)が満たすか。
# TS の側は spec/spec_test.ts が同じ examples を読む。両方が通れば、二つの写しは同じ答えを出す。
require "json"
require "minitest/autorun"
require_relative "../../kit/lib/drops_spec"

class DropsSpecTest < Minitest::Test
  ROOT = File.expand_path("../..", __dir__)
  EX = JSON.parse(File.read(File.join(ROOT, "spec", "drops.json"), encoding: "UTF-8")).fetch("examples")
  RE = {
    "registry" => FelesBuild::DropsSpec::REGISTRY_NAME_RE,
    "drop" => FelesBuild::DropsSpec::DROP_NAME_RE,
    "uuid" => FelesBuild::DropsSpec::UUID_RE,
    "semver" => FelesBuild::DropsSpec::SEMVER_RE,
  }.freeze

  def test_names
    EX.fetch("names").each do |key, ex|
      re = RE.fetch(key)
      ex.fetch("ok").each { |s| assert_match re, s, "#{key}: #{s} は通るはず" }
      ex.fetch("ng").each { |s| refute_match re, s, "#{key}: #{s} は通らないはず" }
    end
  end

  def test_aliases
    EX.fetch("alias").each do |a|
      got = FelesBuild::DropsSpec.public_send("#{a['kind']}_alias", a["uuid"], a["version"])
      assert_equal a["is"], got
    end
  end

  def test_generated_files_are_fresh
    ok = system("ruby", File.join(ROOT, "tools", "scripts", "gen-spec.rb"), "--check", out: File::NULL)
    assert ok, "spec/drops.json と生成物がずれている。deno task spec:gen"
  end
end
