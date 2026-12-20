#!/bin/sh
set -eu

REPO="noobyco/autopush"
INSTALL_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/autopush"
BIN_DIR="$HOME/.local/bin"
APP_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
ICON_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/icons/hicolor/256x256/apps"
TMP_DIR="$(mktemp -d)"

cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

ARCH="$(uname -m)"
case "$ARCH" in
  x86_64|amd64) ASSET_ARCH="x64" ;;
  aarch64|arm64) ASSET_ARCH="arm64" ;;
  *)
    echo "Unsupported architecture: $ARCH" >&2
    exit 1
    ;;
esac

command -v curl >/dev/null 2>&1 || { echo "curl is required." >&2; exit 1; }
command -v tar >/dev/null 2>&1 || { echo "tar is required." >&2; exit 1; }

RELEASE_URL="https://github.com/$REPO/releases/latest/download/AutoPush-linux-$ASSET_ARCH.tar.gz"
APPIMAGE_URL="https://github.com/$REPO/releases/latest/download/AutoPush-linux-$ASSET_ARCH.AppImage"

echo "Installing AutoPush ($ASSET_ARCH) without sudo..."
mkdir -p "$BIN_DIR" "$APP_DIR" "$ICON_DIR"

if curl -fsIL "$RELEASE_URL" >/dev/null 2>&1; then
  curl -fL "$RELEASE_URL" -o "$TMP_DIR/autopush.tar.gz"
  rm -rf "$INSTALL_DIR"
  mkdir -p "$INSTALL_DIR"
  tar -xzf "$TMP_DIR/autopush.tar.gz" -C "$INSTALL_DIR" --strip-components=1
  BIN_TARGET="$INSTALL_DIR/AutoPush"
  if [ -f "$INSTALL_DIR/resources/app/desktop/brand/logo.png" ]; then
    cp "$INSTALL_DIR/resources/app/desktop/brand/logo.png" "$ICON_DIR/autopush.png"
  fi
elif curl -fsIL "$APPIMAGE_URL" >/dev/null 2>&1; then
  rm -rf "$INSTALL_DIR"
  mkdir -p "$INSTALL_DIR"
  curl -fL "$APPIMAGE_URL" -o "$INSTALL_DIR/AutoPush.AppImage"
  chmod +x "$INSTALL_DIR/AutoPush.AppImage"
  BIN_TARGET="$INSTALL_DIR/AutoPush.AppImage"
else
  echo "No prebuilt Linux release found yet at https://github.com/$REPO/releases/latest." >&2
  echo "Build from source instead: git clone https://github.com/$REPO.git && cd autopush && npm ci && npm run package" >&2
  exit 1
fi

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

echo "Installed AutoPush!"
echo "  Binary:   $BIN_DIR/autopush"
echo "  Launcher: $APP_DIR/autopush.desktop"
echo "Run 'autopush' or open AutoPush from your app launcher."
