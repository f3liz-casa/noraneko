# SPDX-License-Identifier: MPL-2.0

require "fileutils"
require_relative "builder"
require_relative "defines"
require_relative "initializer"
require_relative "injector"
require_relative "language"
require_relative "patcher"
require_relative "symlinker"
require_relative "update"
require_relative "utils"

module FelesBuild
  # Linux で配る形を作る(feles-build pack)。_dist/package/ に、展開すれば動く tar.xz と、PKGBUILD を置く。
  #
  # _dist/bin は使わない。あちらは dev の道具で、preferences.xhtml の CSP に localhost が足してあり、
  # noraneko の部分は手元の木への近道になっている。ここでは runtime をまっさらから広げて、実体を入れる。
  module Packer
    LOGGER = Utils::Logger.new("packer")

    OUT = Defines.in_root("_dist", "package")
    TREE = File.join(OUT, Defines::BRANDING[:base_name])
    FEATURES = "noraneko-features"
    LANGS = %w[ja].freeze

    # mach が読むもの。配るものには要らない
    BUILD_ONLY = %w[jar.mn moz.build package.json].freeze
    # 自分で自分を書き替えるためのもの。更新は package を入れ替えて行う
    UPDATER_FILES = %w[updater updater.ini update-settings.ini precomplete removed-files icons].freeze

    # 言葉を選んでいない人には、OS の言葉で出す。無い言葉なら default.locale(en-US)になる
    PREFS = <<~JS
      pref("intl.locale.requested", "");
    JS

    def self.run
      raise "pack は Linux だけ" unless Defines::PLATFORM == :linux && !Defines::STOCK_FIREFOX
      raise "pack はまだ tools/patches を当てない" if Patcher.patches_in(Patcher::DIR).any?

      Symlinker.run
      Builder.run("production", Update.build_id)
      spread_runtime
      mount_features
      LANGS.each { |lang| Language.lay(TREE, lang, Language.fetch(Language.version_of(TREE), lang)) }
      drop_updater
      write(File.join("browser", "defaults", "preferences", "noraneko-package.js"), PREFS)
      FileUtils.cp(Defines.in_root("packaging", "linux", "noraneko.desktop"), TREE)
      FileUtils.cp(Defines.in_root("LICENSE"), TREE)

      version = version_for(Language.version_of(TREE), Time.now.utc)
      archive = seal(version)
      write_pkgbuild(version, archive)
      LOGGER.success "Packed: #{archive}"
    end

    # Firefox の版 + 作った日。日が進めば必ず大きくなるので、pacman が新しいほうを選べる
    def self.version_for(gecko, time) = "#{gecko}.#{time.strftime('%Y%m%d')}"

    def self.spread_runtime
      file = Defines.in_root(Defines.bin_archive[:filename])
      Initializer.download(file, Initializer.runtime_url(File.basename(file))) unless File.exist?(file)
      FileUtils.rm_rf(OUT)
      FileUtils.mkdir_p(OUT)
      Utils.run("tar", "-xJf", file, "-C", OUT)
      raise "flat 配置の runtime ではない: #{file}" unless File.exist?(File.join(TREE, "chrome.manifest"))

      ini = File.read(File.join(TREE, "application.ini"))
      LOGGER.info "Runtime: #{ini[/^Version=(.+)$/, 1]} (BuildID #{ini[/^BuildID=(.+)$/, 1]}) from #{file}"
    end

    def self.mount_features
      dir = File.join(TREE, FEATURES)
      FileUtils.mkdir_p(dir)
      Defines::FEATURE_MOUNTS.each do |name, source|
        Utils.run("cp", "-rL", Defines.in_root(source), File.join(dir, name))
      end
      Dir.glob(File.join(dir, "**", "*")).each do |path|
        FileUtils.rm(path) if File.file?(path) && (BUILD_ONLY.include?(File.basename(path)) || path.end_with?(".map"))
      end
      File.write(File.join(dir, "noraneko.manifest"), Injector::FLAT_MANIFEST)
      append("chrome.manifest", "manifest #{FEATURES}/noraneko.manifest")
    end

    # --disable-updater で焼いたときと同じ所を閉じる: 定期の問い合わせと、画面の「更新を確認」
    def self.drop_updater
      UPDATER_FILES.each { |name| FileUtils.rm_rf(File.join(TREE, name)) }
      edit("components/components.manifest", /^category update-timer nsUpdateService .*\n/, "")
      edit("modules/AppConstants.sys.mjs", /\bMOZ_UPDATER: true,/, "MOZ_UPDATER: false,")
    end

    def self.edit(relative, pattern, to)
      path = File.join(TREE, relative)
      text = File.read(path)
      raise "#{relative} に #{pattern.inspect} が一つだけ、ではない" unless text.scan(pattern).size == 1

      File.write(path, text.sub(pattern) { to })
    end

    def self.append(relative, line)
      path = File.join(TREE, relative)
      File.write(path, "#{File.read(path).rstrip}\n#{line}\n")
    end

    def self.write(relative, text)
      path = File.join(TREE, relative)
      FileUtils.mkdir_p(File.dirname(path))
      File.write(path, text)
    end

    def self.seal(version)
      Utils.run("chmod", "-R", "u+rwX,go+rX,go-w", TREE)
      archive = File.join(OUT, "noraneko-#{version}-linux-#{Defines::ARCH}.tar.xz")
      LOGGER.info "Compressing #{File.basename(archive)} ..."
      Utils.run("tar", "--sort=name", "--owner=0", "--group=0", "--numeric-owner", "-I", "xz -T0 -6",
                "-cf", archive, "-C", OUT, File.basename(TREE))
      archive
    end

    def self.pkgbuild(values)
      File.read(Defines.in_root("packaging", "arch", "PKGBUILD.in")).gsub(/@([A-Z0-9]+)@/) { values.fetch($1) }
    end

    def self.write_pkgbuild(version, archive)
      sum = Utils.run("sha256sum", archive)[:stdout].split.first
      File.write(File.join(OUT, "PKGBUILD"), pkgbuild("VERSION" => version, "ARCH" => Defines::ARCH, "SHA256" => sum))
    end
  end
end
