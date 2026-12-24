# SPDX-License-Identifier: MPL-2.0
#
#   ruby tools/test/language_test.rb   (npm run test:tools に入っている)

require "minitest/autorun"
require "tmpdir"
require_relative "../lib/language"

class LanguageTest < Minitest::Test
  L = FelesBuild::Language

  def write(root, files)
    files.each do |name, text|
      path = File.join(root, name)
      FileUtils.mkdir_p(File.dirname(path))
      File.write(path, text)
    end
  end

  def setup
    @tmp = Dir.mktmpdir
    @dir = File.join(@tmp, "bin")
    write(@dir, "res/multilocale.txt" => "en-US\n", "default.locale" => "en-US", "localization/en-US/a.ftl" => "a = A",
                "chrome/chrome.manifest" => "locale global en-US en-US/locale/en-US/global/\n", "browser/chrome/chrome.manifest" => "content browser browser/content/\n",
                "browser/localization/en-US/branding/brand.ftl" => "Noraneko", "browser/chrome/en-US/locale/branding/brand.properties" => "Noraneko")
    pack = File.join(@tmp, "pack")
    resources = { "global" => "chrome/ja/locale/ja/global/", "browser" => "browser/chrome/ja/locale/browser/",
                  "global-platform" => { "linux" => "chrome/ja/locale/ja/global-platform/unix/", "win" => "chrome/ja/locale/ja/global-platform/win/" } }
    write(pack, "manifest.json" => JSON.generate(languages: { ja: { chrome_resources: resources } }), "localization/ja/a.ftl" => "a = あ",
                "chrome/ja/locale/ja/global/x.properties" => "x", "browser/chrome/ja/locale/browser/y.properties" => "y",
                "browser/localization/ja/branding/brand.ftl" => "Firefox", "browser/chrome/ja/locale/branding/brand.properties" => "Firefox")
    @xpi = File.join(@tmp, "ja.xpi")
    Dir.chdir(pack) { system("zip", "-q", "-r", @xpi, ".") }
  end

  def teardown = FileUtils.rm_rf(@tmp)
  def read(name) = File.read(File.join(@dir, name))

  def test_lays_words_and_keeps_the_name
    2.times { L.lay(@dir, "ja", @xpi) } # 二度置いても、行は増えない
    assert_equal "a = あ", read("localization/ja/a.ftl")
    assert_equal %w[Noraneko Noraneko], [read("browser/localization/ja/branding/brand.ftl"), read("browser/chrome/ja/locale/branding/brand.properties")]
    assert_equal ["locale global en-US en-US/locale/en-US/global/", "locale global ja ja/locale/ja/global/",
                  "locale global-platform ja ja/locale/ja/global-platform/unix/ os=LikeUnix",
                  "locale global-platform ja ja/locale/ja/global-platform/win/ os=WINNT"], read("chrome/chrome.manifest").lines(chomp: true)
    assert_equal ["content browser browser/content/", "locale browser ja ja/locale/browser/"], read("browser/chrome/chrome.manifest").lines(chomp: true)
  end

  def test_default_follows_the_choice_and_goes_back
    L.lay(@dir, "ja", @xpi)
    L.run(@dir, "ja")
    assert_equal "ja", read("default.locale")
    L.run(@dir, "")
    assert_equal ["en-US", %w[en-US ja]], [read("default.locale"), L.packaged(@dir)]
  end
end
