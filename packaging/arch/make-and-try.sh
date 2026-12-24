#!/bin/bash
# SPDX-License-Identifier: MPL-2.0
# Manjaro の容れものの中で動かす: PKGBUILD から package を作り、入れて、起こして、外す。
#
#   docker run --rm -v "$PWD/_dist/package:/pack" -v "$PWD/packaging/arch:/arch:ro" manjarolinux/base bash /arch/make-and-try.sh
set -euo pipefail

quiet() { "$@" >/tmp/log 2>&1 || { tail -30 /tmp/log; return 1; }; }

pacman-mirrors --geoip >/dev/null 2>&1 || true
quiet pacman -Syu --noconfirm --noprogressbar
quiet pacman -S --needed --noconfirm --noprogressbar fakeroot binutils debugedit ttf-dejavu

useradd -m cat
install -d -o cat /home/cat/build
cp /pack/PKGBUILD /pack/noraneko-*-linux-*.tar.xz /home/cat/build/
cd /home/cat/build
su cat -c 'makepkg --nodeps --noconfirm'
quiet pacman -U --noconfirm --noprogressbar noraneko-bin-*.pkg.tar.zst
pacman -Q noraneko-bin

missing="$(for f in /usr/lib/noraneko/noraneko /usr/lib/noraneko/*.so; do
  LD_LIBRARY_PATH=/usr/lib/noraneko ldd "$f"
done | grep 'not found' | sort -u || true)"
[ -z "$missing" ] || { echo "足りない部品: $missing"; exit 1; }

su cat -c 'noraneko --version'
su cat -c 'timeout 90 noraneko --headless --screenshot ~/seen.png --window-size=800,600 "data:text/html,<h1>neko</h1>"' >/tmp/log 2>&1 || true
[ -s /home/cat/seen.png ] || { echo "起きたけれど、頁が写らなかった"; tail -30 /tmp/log; exit 1; }

quiet pacman -R --noconfirm --noprogressbar noraneko-bin
[ ! -e /usr/lib/noraneko ] && [ ! -e /usr/bin/noraneko ] || { echo "外したのに残っている"; exit 1; }

cp noraneko-bin-*.pkg.tar.zst /pack/
echo "ok: $(cd /pack && ls noraneko-bin-*.pkg.tar.zst)"
