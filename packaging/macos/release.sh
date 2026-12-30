#!/bin/zsh
set -eu
cd "${0:A:h:h:h}"
UNIVERSAL=1 zsh native/build.sh
dir=$(mktemp -d "$PWD/.local/image.XXXXXX")
ditto .local/F2W.app "$dir/F2W.app"
cp packaging/macos/{Install,Uninstall}.command "$dir/"
cp -R README.md README.ru.md RELEASE.md THIRD_PARTY.md docs LICENSE "$dir/"
hdiutil create -ov -format UDZO -fs HFS+ -volname F2W -srcfolder "$dir" .local/F2W-0.7.0-macOS-Universal.dmg
hdiutil verify .local/F2W-0.7.0-macOS-Universal.dmg
