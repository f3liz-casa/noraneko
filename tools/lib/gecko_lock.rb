# SPDX-License-Identifier: MPL-2.0

# gecko.lock を読む。TOML の道具は入れず、この一枚が使う形(節と `key = "字"` / `key = 数`)だけ読む。
# 知らない形の行があれば、黙って捨てずに止まる(読み違えた版で建てるより、ここで転ぶほうがいい)。
module FelesBuild
  module GeckoLock
    PATH = File.expand_path("../../gecko.lock", __dir__)

    class Error < StandardError; end

    def self.parse(text, path: PATH)
      lock = {}
      section = nil
      text.each_line.with_index(1) do |raw, n|
        line = raw.strip
        next if line.empty? || line.start_with?("#")

        if (m = line.match(/\A\[([a-z][a-z0-9_-]*)\]\s*(?:#.*)?\z/))
          section = lock[m[1]] ||= {}
        elsif (m = line.match(/\A([a-z][a-z0-9_]*)\s*=\s*(?:"([^"]*)"|(-?\d+))\s*(?:#.*)?\z/))
          raise Error, "#{path}:#{n}: 節の外に #{m[1]} がある" unless section
          section[m[1]] = m[2] || Integer(m[3])
        else
          raise Error, "#{path}:#{n}: 読めない行: #{raw.strip}"
        end
      end
      lock
    end

    # 一つの値だけ書き換えた本文を返す。行末の注や並び、ほかの行は触らない。
    # 無い節・無い鍵には足さない(錨を増やすのは人が書く PR で)。
    def self.set(text, section, key, value)
      current = nil
      done = false
      lit = value.is_a?(Integer) ? value.to_s : %("#{value}")
      out = text.each_line.map do |line|
        if (m = line.match(/\A\s*\[([a-z][a-z0-9_-]*)\]/))
          current = m[1]
          line
        elsif current == section && !done &&
              (m = line.match(/\A(\s*#{Regexp.escape(key)}\s*=\s*)(?:"[^"]*"|-?\d+)(.*)\z/m))
          done = true
          "#{m[1]}#{lit}#{m[2]}"
        else
          line
        end
      end.join
      raise Error, "#{section}.#{key} が無いので書けない" unless done
      out
    end

    # "160.0" → "FIREFOX_160_0_RELEASE"
    def self.release_tag(version) = "FIREFOX_#{version_of(version).join('_')}_RELEASE"

    def self.load(path = PATH) = parse(File.read(path, encoding: "UTF-8"), path: path)

    def self.fetch(*keys, path: PATH)
      value = keys.reduce(load(path)) { |h, k| h.is_a?(Hash) ? h[k] : nil }
      raise Error, "#{path}: #{keys.join('.')} が無い" if value.nil?
      value
    end

    # "FIREFOX_155_0_1_RELEASE" / "155.0.1" / "160.0" → [155, 0, 1]
    def self.version_of(s)
      digits = s.to_s.sub(/\AFIREFOX_/, "").sub(/_RELEASE\z/, "").split(/[._]/)
      raise Error, "版として読めない: #{s}" if digits.empty? || digits.any? { |d| d !~ /\A\d+\z/ }
      digits.map(&:to_i)
    end

    def self.major(s) = version_of(s).first
  end
end
