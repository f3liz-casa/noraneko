# SPDX-License-Identifier: MPL-2.0
#
#   ruby tools/test/gecko_lock_test.rb   (deno task test:tools に入っている)
#
# gecko.lock の読みかた。読み違えると、違う Firefox で建てることになるので、知らない行は止まること。

require "minitest/autorun"
require_relative "../lib/gecko_lock"

class GeckoLockTest < Minitest::Test
  GL = FelesBuild::GeckoLock

  def test_節と字と数を読む
    lock = GL.parse(<<~TOML)
      # 頭の注
      [runtime]
      gecko = "160.0"   # 行末の注
      [check]
      max_gap = 2
    TOML
    assert_equal({ "runtime" => { "gecko" => "160.0" }, "check" => { "max_gap" => 2 } }, lock)
  end

  def test_知らない形の行で止まる
    assert_raises(GL::Error) { GL.parse("[runtime]\ngecko = 160.0.1\n") }
    assert_raises(GL::Error) { GL.parse("[runtime]\ngecko = ['160']\n") }
  end

  def test_節の外の鍵で止まる
    assert_raises(GL::Error) { GL.parse("gecko = \"160.0\"\n") }
  end

  def test_版の読みかた
    assert_equal [155, 0, 1], GL.version_of("FIREFOX_155_0_1_RELEASE")
    assert_equal [160, 0], GL.version_of("160.0")
    assert_equal 149, GL.major("149.0.2")
    assert_raises(GL::Error) { GL.version_of("FIREFOX_NIGHTLY") }
  end

  def test_本物の_gecko_lock_が読める
    %w[runtime.gecko runtime.commit stock.firefox tabbrowser.pin tabbrowser.verified].each do |key|
      refute_nil GL.fetch(*key.split(".")), key
    end
    assert_match(/\A\h{40}\z/, GL.fetch("runtime", "commit"))
  end

  def test_無い鍵は言う
    assert_raises(GL::Error) { GL.fetch("runtime", "nope") }
  end
end
