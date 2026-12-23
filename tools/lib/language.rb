# SPDX-License-Identifier: MPL-2.0

require "fileutils"
require "json"
require "tmpdir"
require_relative "defines"
require_relative "initializer"
require_relative "omni"
require_relative "utils"

module FelesBuild
  # 本体(Firefox の部分)の言葉。runtime には en-US しか入っていない。
  #
  #   NORANEKO_LANG=ja npm run feles-build -- prepare stage
  #
  # Mozilla が同じ版のために出している言語パックから、言葉のファイルだけを本体に置く。拡張として
  # 入れないのは、名前まで「Firefox」になるから。ブランドの字は en-US のもの(Noraneko)を写す。
  # noraneko 自身の言葉(i18n/)は、本体の言葉についていく。
  module Language
    LOGGER = Utils::Logger.new("language")
    BASE = "en-US"
    BRANDING = ["browser/localization/%s/branding", "browser/chrome/%s/locale/branding"].freeze

    def self.run(dir = Defines::BIN_DIR, lang = ENV["NORANEKO_LANG"].to_s)
      lang = BASE if lang.empty?
      if Omni.packaged?
        LOGGER.warn "omni 配置にはまだ繋いでいない。#{BASE} のまま" unless lang == BASE
        return
      end
      lay(dir, lang, fetch(version_of(dir), lang)) unless packaged(dir).include?(lang)
      # 人が言葉を選んでいないとき(intl.locale.requested が無い)に使われるもの
      default = File.join(dir, "default.locale")
      return if File.exist?(default) && File.read(default).strip == lang
      File.write(default, lang)
      LOGGER.success "Default language: #{lang}"
    end

    def self.version_of(dir) = File.read(File.join(dir, "application.ini"))[/^Version=(.+)$/, 1].strip

    def self.packaged(dir) = File.read(File.join(dir, "res", "multilocale.txt")).strip.split(/\s*,\s*/)

    def self.fetch(version, lang)
      file = Defines.in_root("_dist", "lang", "#{lang}-#{version}.xpi")
      return file if File.exist?(file)
      FileUtils.mkdir_p(File.dirname(file))
      # 中身はどの OS でも同じ(OS で違うところは、中で分かれている)
      Initializer.download(file, "https://archive.mozilla.org/pub/firefox/releases/#{version}/linux-x86_64/xpi/#{lang}.xpi")
      file
    end

    def self.lay(dir, lang, xpi)
      Dir.mktmpdir("nora-lang-") do |tmp|
        Initializer.unzip(xpi, tmp)
        resources = JSON.parse(File.read(File.join(tmp, "manifest.json"))).dig("languages", lang, "chrome_resources")
        raise "#{xpi} に #{lang} が無い" unless resources

        %W[localization/#{lang} browser/localization/#{lang} chrome/#{lang} browser/chrome/#{lang}].each do |part|
          FileUtils.rm_rf(File.join(dir, part))
          FileUtils.cp_r(File.join(tmp, part), File.join(dir, part))
        end
        BRANDING.each do |part|
          to = File.join(dir, format(part, lang))
          FileUtils.rm_rf(to)
          FileUtils.cp_r(File.join(dir, format(part, BASE)), to)
        end
        manifest_lines(resources, lang).each do |manifest, lines|
          path = File.join(dir, manifest)
          kept = File.readlines(path, chomp: true).reject { |line| line.split[0] == "locale" && line.split[2] == lang }
          File.write(path, "#{(kept + lines).join("\n")}\n")
        end
      end
      # 最後に名乗る。途中で転んだら、次にやり直せるように
      File.write(File.join(dir, "res", "multilocale.txt"), [*packaged(dir), lang].uniq.join(","))
      LOGGER.success "Laid #{lang} into the runtime."
    end

    OS_FLAGS = { "linux" => "os=LikeUnix", "android" => "os=Android", "macosx" => "os=Darwin", "win" => "os=WINNT" }.freeze

    # 言語パックの chrome_resources を、chrome.manifest の行にする。{ 置く manifest => 行 }
    def self.manifest_lines(resources, lang)
      resources.each_with_object(Hash.new { |h, k| h[k] = [] }) do |(name, where), out|
        paths = where.is_a?(Hash) ? where.map { |os, path| [path, " #{OS_FLAGS.fetch(os)}"] } : [[where, ""]]
        paths.each do |path, flag|
          root = path[%r{\A(browser/)?chrome/}] or raise "知らない置き場: #{path}"
          out["#{root}chrome.manifest"] << "locale #{name} #{lang} #{path.delete_prefix(root)}#{flag}"
        end
      end
    end
  end
end
