#!/bin/zsh
set -eu
cd "${0:A:h:h}"
app="$PWD/.local/F2W.app"
dest="$app/Contents"
mkdir -p "$dest/MacOS" "$dest/Resources/engine" .local/Reel.iconset
export CLANG_MODULE_CACHE_PATH="${CLANG_MODULE_CACHE_PATH:-$PWD/.local/cache}"
archs=($(uname -m))
if [[ "${UNIVERSAL:-0}" == 1 ]]; then
  archs=(arm64 x86_64)
  for arch in arm64 x64; do
    file="node-v24.24.0-darwin-$arch.tar.gz"
    if [[ ! -e ".local/$file" ]]; then
      curl -fL --retry 2 "https://nodejs.org/dist/v24.24.0/$file" -o ".local/$file"
    fi
    sum=a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14
    [[ "$arch" != x64 ]] || sum=584e8ea7a28ae61bd74d550c23883026b6febf7c0def35588a0ff62128875272
    echo "$sum  .local/$file" | shasum -a 256 -c -
    tar -C .local -xzf ".local/$file" "node-v24.24.0-darwin-$arch/bin/node" "node-v24.24.0-darwin-$arch/LICENSE"
  done
  lipo -create .local/node-v24.24.0-darwin-*/bin/node -output "$dest/MacOS/node"
  cp .local/node-v24.24.0-darwin-arm64/LICENSE "$dest/Resources/NODE-LICENSE.txt"
else
  cp "$(command -v node)" "$dest/MacOS/node"
fi
[[ -e node_modules/esbuild/package.json ]] || npm ci --ignore-scripts
proxies=()
bins=()
for arch in "${archs[@]}"; do
  clang -fobjc-arc -arch "$arch" -mmacosx-version-min=14.0 -framework Foundation -framework CFNetwork packaging/macos/Proxy.m -o ".local/proxy-$arch"
  proxies+=(".local/proxy-$arch")
  swiftc -O -parse-as-library -target "$arch-apple-macos14.0" -module-cache-path "$CLANG_MODULE_CACHE_PATH" native/*.swift -o ".local/F2W-$arch"
  bins+=(".local/F2W-$arch")
done
lipo -create "${proxies[@]}" -output "$dest/MacOS/F2WProxy"
lipo -create "${bins[@]}" -output "$dest/MacOS/ReelScout"
# Inspect both slices without launching Intel binaries through Rosetta.
for binary in ReelScout node F2WProxy; do
  lipo "$dest/MacOS/$binary" -verify_arch "${archs[@]}"
done
cp native/Info.plist "$dest/"
cat native/Brand.swift native/Icon.tool > .local/draw.swift
swift -module-cache-path "$CLANG_MODULE_CACHE_PATH" .local/draw.swift "$PWD/.local/Reel.iconset"
iconutil -c icns .local/Reel.iconset -o "$dest/Resources/F2W.icns"
cp -R lib package.json desktop.js maintenance.js freshclam.conf media.sb "$dest/Resources/engine/"
node packaging/bundle.mjs "$dest/Resources/engine"
cp LICENSE packaging/macos/{Setup,Uninstall}.command "$dest/Resources/"
codesign --force --deep --sign - "$app"
codesign --verify --deep --strict "$app"
echo "$app"
