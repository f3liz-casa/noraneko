# SPDX-License-Identifier: MPL-2.0

require "fileutils"
require "json"
require_relative "defines"
require_relative "update"
require_relative "utils"

module FelesBuild
  # 出来上がりを作る段。vite を library として使うのではなく、各 package の
  # `npm run build` を順に起こすだけ(束ねるのは Node の道具のほうが得意なので、そこは任せる)。
  # npm run に渡す引数は `--` の後ろ。tsdown は --env.X=Y をそのまま受け取る。
  module Builder
    LOGGER = Utils::Logger.new("builder")

    def self.package_version
      JSON.parse(File.read(Defines.in_root("package.json")))["version"]
    end

    # [走らせるもの, どこで]。dev と production の違いは chrome を先に建てるかどうかだけ。
    def self.commands(mode, buildid2)
      version = package_version
      chrome = [%w[npm exec -- vite build --base chrome://noraneko/content], "browser-features/chrome"]
      loader_modules = [
        ["npm", "run", "build", "--", "--env.MODE=#{mode}",
         "--env.__BUILDID2__=#{buildid2}", "--env.__VERSION2__=#{version}"],
        "bridge/loader-modules",
      ]
      startup = [["npm", "run", "build", "--", "--env.MODE=#{mode}"], "bridge/startup"]
      webext_actors = [["npm", "run", "build", "--", "--env.MODE=#{mode}"], "browser-features/webext-actors"]
      plain = %w[
        browser-features/pages-aboutDialog
        browser-features/pages-newtab
        browser-features/settings
      ].map { |dir| [%w[npm run build], dir] }

      middle = mode.start_with?("dev") ? [loader_modules, chrome] : [chrome, loader_modules]
      [startup, *middle, webext_actors, *plain]
    end

    # npm の packages が package-lock.json のとおりに入っているか。入っていなければ `npm ci`。
    # deno のときは `deno task` が勝手に揃えてくれたので、clone して二つの命令で起きた。
    # それを保つ(README の「Two commands」)。npm は入れ終えると node_modules/.package-lock.json を書く。
    # CI は先に `npm ci` を走らせているので、ここでは何もしない。
    def self.ensure_deps
      lock = Defines.in_root("package-lock.json")
      done = Defines.in_root("node_modules", ".package-lock.json")
      return if File.exist?(done) && File.mtime(done) >= File.mtime(lock)

      LOGGER.info "npm packages are missing or older than package-lock.json; running `npm ci`"
      result = Utils.run_checked("npm", "ci", "--no-audit", "--no-fund", cwd: Defines.in_root)
      return if result[:success]

      raise "`npm ci` failed\nSTDOUT:\n#{result[:stdout]}\nSTDERR:\n#{result[:stderr]}"
    end

    def self.run(mode, buildid2)
      LOGGER.info "Building features with mode=#{mode}"
      ensure_deps

      begin
        Update.write_buildid2(buildid2)
      rescue => e
        LOGGER.error "Failed to write buildid2: #{e.message}"
      end

      commands(mode, buildid2).each do |command, dir|
        cwd = Defines.in_root(dir)
        LOGGER.info "Running `#{command.join(' ')}` in `#{cwd}`"
        result = Utils.run_checked(*command, cwd: cwd)
        next if result[:success]

        raise "Build command `#{command.join(' ')}` in `#{cwd}` failed\n" \
              "STDOUT:\n#{result[:stdout]}\nSTDERR:\n#{result[:stderr]}"
      end

      if mode.start_with?("production")
        out = Defines.in_root("_dist", "noraneko")
        FileUtils.rm_rf(out)
        FileUtils.mkdir_p(out)
        Utils.create_feature_symlinks(out)
      end

      LOGGER.success "Build complete."
    end
  end
end
