#!/bin/zsh
set -eu
# Operate only on the installed user bundle, even when run from the DMG.
uninstall_f2w() {
  local app="$HOME/Applications/F2W.app"
  local root="$HOME/Library/Application Support/F2W"
  local legacy="$HOME/WebstormProjects/reel-scout"
  if [[ ! -f "$root/.data/.settings.sqlite" && -f "$legacy/.data/.settings.sqlite" ]];then root="$legacy";fi
  if [[ ! -d "$app" || -L "$app" || "$(plutil -extract CFBundleIdentifier raw "$app/Contents/Info.plist")" != local.reelscout.desktop ]];then
    echo "F2W not installed at $app";return 1
  fi
  echo "F2W · $app"
  echo "Data: $root/.data"
  if [[ -f "$root/.data/location.json" ]];then cat "$root/.data/location.json";echo;fi
  echo 'APP = remove the app only / удалить только приложение'
  echo 'DELETE = permanently delete F2W, its settings and local videos / удалить также настройки и видео F2W навсегда'
  echo 'Enter = cancel / отменить'
  read 'reply? > '
  [[ "$reply" == DELETE || "$reply" == APP ]] || return 0
  if pgrep -x ReelScout >/dev/null;then echo 'Quit F2W first / Сначала закройте F2W';return 1;fi
  if [[ "$reply" == DELETE ]];then
    if [[ -d "$root" ]];then
      (cd "$root" && "$app/Contents/MacOS/node" "$app/Contents/Resources/engine/maintenance.js" --purge-confirmed) || return 1
      if [[ "$root" != "$legacy" ]];then rmdir "$root" 2>/dev/null || true;fi
    fi
    defaults delete local.reelscout.desktop 2>/dev/null || true
    rm -rf "$HOME/Library/Caches/local.reelscout.desktop" "$HOME/Library/Saved Application State/local.reelscout.desktop.savedState"
  fi
  cd /
  rm -rf "$app"
  echo 'F2W removed / F2W удалён'
}
uninstall_f2w
