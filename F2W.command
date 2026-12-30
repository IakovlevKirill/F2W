#!/bin/zsh
set -eu
cd "${0:A:h}"
app="$HOME/Applications/F2W.app"
if [[ ! -d "$app" ]]; then
  app="$PWD/.local/F2W.app"
  if [[ ! -d "$app" ]]; then
    export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
    if ! command -v node >/dev/null && [[ -s "$HOME/.nvm/nvm.sh" ]]; then
      source "$HOME/.nvm/nvm.sh"
    fi
    zsh native/build.sh
  fi
fi
exec open "$app"
