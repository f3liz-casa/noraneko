# SPDX-License-Identifier: MPL-2.0
# このファイルは tools/scripts/gen-spec.rb が spec/drops.json から書いた。手で直さず、元を直して `deno task spec:gen`

module FelesBuild
  module DropsSpec
    SPEC_VERSION = "1.0"

    # registry の名前
    REGISTRY_NAME_RE = /\A[a-z0-9][a-z0-9._-]{0,31}\z/
    # drop の札(registry の中の dir の名前)
    DROP_NAME_RE = /\A[a-z0-9][a-z0-9._-]{0,63}\z/
    # drop の正体。小文字
    UUID_RE = /\A[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\z/
    # 配る版。dl の /drop/<uuid>/v/<semver>/
    SEMVER_RE = /\A\d+\.\d+\.\d+\z/

    # resource:// の別名。版を含めるのは、module cache が URL 単位で、同じ session で版を替えたとき古いのが残らないように
    def self.sanitize(s) = s.gsub(/[^a-z0-9]/i, "-").downcase

    # drop の xpi の root。入れる側が張り、build-drop が parent/child の URL をこれに書き換える
    def self.drop_alias(uuid, version) = sanitize("noraneko-drop-#{uuid}-#{version}")

    # library drop の root。入れる側が張り、build.ts が lib.js と wasm/ をここから読む
    def self.dep_alias(uuid, version) = sanitize("noraneko-dep-#{uuid}-#{version}")
  end
end
