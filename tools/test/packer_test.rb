# SPDX-License-Identifier: MPL-2.0
#
#   ruby tools/test/packer_test.rb   (npm run test:tools に入っている)

require "minitest/autorun"
require "time"
require_relative "../lib/packer"

class PackerTest < Minitest::Test
  Packer = FelesBuild::Packer

  def test_version_grows_with_the_day_and_with_firefox
    versions = [["162.0.2", "2026-12-24"], ["162.0.2", "2027-01-03"], ["162.0.10", "2026-12-01"], ["163.0", "2026-11-30"]]
               .map { |gecko, day| Packer.version_for(gecko, Time.parse("#{day}T00:00:00Z")) }
    assert_equal "162.0.2.20261224", versions.first
    assert_equal versions, versions.sort_by { |v| v.split(".").map(&:to_i) }
    versions.each { |v| refute_match(/[-:\/\s]/, v, "pacman の pkgver に使えない字") }
  end

  def test_pkgbuild_has_no_blank_left
    text = Packer.pkgbuild("VERSION" => "1.2", "ARCH" => "x86_64", "SHA256" => "ab")
    assert_includes text, "pkgver=1.2\n"
    assert_includes text, "arch=('x86_64')"
    refute_match(/@[A-Z0-9]+@/, text)
  end

  def test_pkgbuild_asks_for_the_archive_we_make
    assert_includes Packer.pkgbuild("VERSION" => "1", "ARCH" => "x86_64", "SHA256" => "ab"), "noraneko-$pkgver-linux-$CARCH.tar.xz"
  end
end
