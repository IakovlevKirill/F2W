#!/bin/zsh
set -eu
app="${0:A:h:h:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
echo 'Install/update FFmpeg and ClamAV via Homebrew and download virus definitions?'
echo 'Установить FFmpeg и ClamAV через Homebrew и загрузить антивирусные базы?'
read 'reply? [y/N] '
[[ "$reply" == [yY] ]] || exit 0
brew=/opt/homebrew/bin/brew
[[ "$(uname -m)" == arm64 ]] || brew=/usr/local/bin/brew
if [[ ! -x "$brew" ]]; then
  echo 'Install Homebrew from https://brew.sh first. Затем повторите настройку в F2W.'
  exit 1
fi
"$brew" install ffmpeg clamav
root="$HOME/Library/Application Support/F2W"
legacy="$HOME/WebstormProjects/reel-scout"
if [[ ! -f "$root/.data/.settings.sqlite" && -f "$legacy/.data/.settings.sqlite" ]]; then root="$legacy";fi
mkdir -p "$root"
cd "$root"
"$app/Contents/MacOS/node" "$app/Contents/Resources/engine/maintenance.js" --prepare
echo 'F2W · Готово / Done'
