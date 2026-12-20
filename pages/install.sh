#!/bin/sh
set -eu

REPO="noobyco/autopush"
VERSION="${AUTOPUSH_VERSION:-latest}"
INSTALL_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/autopush"
BIN_DIR="$HOME/.local/bin"
APP_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
ICON_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/icons/hicolor/256x256/apps"

ARCH="$(uname -m)"
case "$ARCH" in
  x86_64|amd64) ASSET_ARCH="x86_64" ;;
  *)
    echo "Unsupported architecture: $ARCH" >&2
    exit 1
    ;;
esac

command -v curl >/dev/null 2>&1 || { echo "curl is required." >&2; exit 1; }

if [ "$VERSION" = "latest" ]; then
  BASE_URL="https://github.com/$REPO/releases/latest/download"
else
  BASE_URL="https://github.com/$REPO/releases/download/$VERSION"
fi

APPIMAGE_URL="$BASE_URL/AutoPush-linux-$ASSET_ARCH.AppImage"
BIN_TARGET="$INSTALL_DIR/AutoPush.AppImage"

echo "Installing AutoPush AppImage ($VERSION, $ASSET_ARCH) without sudo..."
mkdir -p "$INSTALL_DIR" "$BIN_DIR" "$APP_DIR" "$ICON_DIR"

curl -fL "$APPIMAGE_URL" -o "$BIN_TARGET.tmp" || {
  rm -f "$BIN_TARGET.tmp"
  echo "No Linux AppImage found for version '$VERSION' at $APPIMAGE_URL" >&2
  exit 1
}
chmod +x "$BIN_TARGET.tmp"
mv "$BIN_TARGET.tmp" "$BIN_TARGET"

curl -fsSL "https://noobyco.github.io/autopush/logo.png" -o "$ICON_DIR/autopush.png" || true
ln -sf "$BIN_TARGET" "$BIN_DIR/autopush"

cat > "$APP_DIR/autopush.desktop" <<EOF
[Desktop Entry]
Name=AutoPush
Comment=Grok video & YouTube Shorts desktop studio
Exec=$BIN_TARGET %U
Icon=autopush
Terminal=false
Type=Application
Categories=AudioVideo;Video;
StartupWMClass=AutoPush
EOF

echo "Installed AutoPush ($VERSION)!"
echo "  AppImage: $BIN_TARGET"
echo "  Command:  $BIN_DIR/autopush"
echo "  Launcher: $APP_DIR/autopush.desktop"
echo "Run 'autopush' or open AutoPush from your app launcher."
