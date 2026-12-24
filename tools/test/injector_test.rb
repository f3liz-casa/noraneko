# SPDX-License-Identifier: MPL-2.0
#
#   ruby tools/test/injector_test.rb   (npm run test:tools に入っている)
#
# flat 配置の chrome.manifest の行が、defines.rb の FEATURE_MOUNTS で張る名前を指しているか。
# 二つは手で揃えていて、newtab の行が古い名前(pages-newtab)のまま残り、新しいタブが開かなかった。

require "minitest/autorun"
require_relative "../lib/injector"

class InjectorTest < Minitest::Test
  MOUNTS = FelesBuild::Defines::FEATURE_MOUNTS.map(&:first).freeze

  def test_flat_manifest_points_at_mounted_names
    FelesBuild::Injector::FLAT_MANIFEST.each_line do |line|
      words = line.split
      dir =
        case words[0]
        when "content", "resource" then words[2]
        when "skin" then words[3]
        end
      next unless dir
      name = dir.chomp("/").split("/").first
      assert_includes MOUNTS, name, "chrome.manifest の行が、張っていない名前を指している: #{line.strip}"
    end
  end

  # 「このブラウザーについて」の行き先が .xhtml のままで、flat 配置では開かなかった
  def test_about_dialog_points_at_the_page_we_build
    name = FelesBuild::Injector::FLAT_MANIFEST[%r{pages-aboutdialog/content/(\S+)$}, 1]
    assert_path_exists FelesBuild::Defines.in_root("browser-features", "pages-aboutDialog", "public", name)
  end

  def test_every_mount_has_a_manifest_line
    used = FelesBuild::Injector::FLAT_MANIFEST.lines.filter_map do |line|
      words = line.split
      dir = words[0] == "skin" ? words[3] : (%w[content resource].include?(words[0]) ? words[2] : nil)
      dir&.chomp("/")&.split("/")&.first
    end
    (MOUNTS - used).each { |m| flunk "張っているのに chrome.manifest に行が無い: #{m}" }
  end
end
