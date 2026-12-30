#!/bin/zsh
set -eu
src="${0:A:h}/F2W.app"
target="$HOME/Applications/F2W.app"
echo "Install F2W in $target?"
echo 'Установить F2W для текущего пользователя? Существующая медиатека сохранится.'
read 'reply? [y/N] '
[[ "$reply" == [yY] ]] || exit 0
if pgrep -x ReelScout >/dev/null;then echo 'Quit F2W first / Сначала закройте F2W';exit 1;fi
codesign --verify --deep --strict "$src"
mkdir -p "$HOME/Applications"
if [[ -e "$target" || -L "$target" ]];then
  [[ ! -L "$target" && "$(plutil -extract CFBundleIdentifier raw "$target/Contents/Info.plist")" == local.reelscout.desktop ]] || exit 1
fi
workdir=$(mktemp -d "$HOME/Applications/.f2w-install.XXXXXX")
ditto "$src" "$workdir/F2W.app"
codesign --verify --deep --strict "$workdir/F2W.app"
if [[ -e "$target" ]];then mv "$target" "$workdir/old.app";fi
if ! mv "$workdir/F2W.app" "$target";then
  [[ ! -d "$workdir/old.app" ]] || mv "$workdir/old.app" "$target"
  exit 1
fi
[[ ! -d "$workdir/old.app" ]] || rm -rf "$workdir/old.app"
rmdir "$workdir"
"$target/Contents/Resources/Setup.command" || echo 'Retry in Settings / Повторите в настройках F2W'
open "$target"
