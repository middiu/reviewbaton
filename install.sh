#!/usr/bin/env bash
set -euo pipefail

REPO_RAW="${REVIEWBATON_RAW_BASE:-https://raw.githubusercontent.com/middiu/reviewbaton/main}"
RELEASE_BASE="${REVIEWBATON_RELEASE_BASE:-https://github.com/middiu/reviewbaton/releases/latest/download}"
HOME_DIR="${REVIEWBATON_HOME:-$HOME/.reviewbaton}"
BIN_DIR="${REVIEWBATON_BIN_DIR:-$HOME/.local/bin}"
VERSION="${REVIEWBATON_VERSION:-}"

need() {
  command -v "$1" >/dev/null 2>&1 || {
    echo "reviewbaton install: missing required command: $1" >&2
    exit 1
  }
}

need curl
need tar
need uname

os="$(uname -s)"
arch="$(uname -m)"
case "$os" in
  Linux) platform="linux" ;;
  Darwin) platform="darwin" ;;
  *)
    echo "reviewbaton install: unsupported OS $os. Use install.ps1 on Windows." >&2
    exit 1
    ;;
esac
case "$arch" in
  x86_64|amd64) arch_key="x64" ;;
  arm64|aarch64) arch_key="arm64" ;;
  *)
    echo "reviewbaton install: unsupported architecture $arch" >&2
    exit 1
    ;;
esac
asset_key="${platform}-${arch_key}"

if ! command -v node >/dev/null 2>&1; then
  echo "reviewbaton install: Node 22+ is required." >&2
  exit 1
fi
node_major="$(node -p "process.versions.node.split('.')[0]")"
if [ "$node_major" -lt 22 ]; then
  echo "reviewbaton install: Node 22+ is required (found $(node -v))." >&2
  exit 1
fi

tmpdir="$(mktemp -d)"
cleanup() { rm -rf "$tmpdir"; }
trap cleanup EXIT

sha256_file() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{print $1}'
  else
    shasum -a 256 "$1" | awk '{print $1}'
  fi
}

download() {
  curl -fsSL --connect-timeout 15 --max-time 120 "$@"
}

install_from_release() {
  local version="$1"
  local base="$2"
  local archive="reviewbaton-${version}-${asset_key}.tar.gz"
  download "$base/latest.json" -o "$tmpdir/latest.json" 2>/dev/null || return 1
  if [ -z "$version" ]; then
    version="$(node -p "JSON.parse(require('fs').readFileSync('$tmpdir/latest.json','utf8')).version")"
  fi
  archive="reviewbaton-${version}-${asset_key}.tar.gz"
  local url
  url="$(node -e "const m=JSON.parse(require('fs').readFileSync('$tmpdir/latest.json','utf8')); const a=m.assets && m.assets['$asset_key']; if(!a) process.exit(2); process.stdout.write(a.url)")" || return 1
  local expected
  expected="$(node -e "const m=JSON.parse(require('fs').readFileSync('$tmpdir/latest.json','utf8')); process.stdout.write(m.assets['$asset_key'].sha256)")"
  download "$url" -o "$tmpdir/$archive"
  local actual
  actual="$(sha256_file "$tmpdir/$archive")"
  if [ "$actual" != "$expected" ]; then
    echo "reviewbaton install: checksum mismatch for $archive" >&2
    exit 1
  fi
  mkdir -p "$HOME_DIR/versions/$version"
  tar -xzf "$tmpdir/$archive" -C "$HOME_DIR/versions/$version"
  printf '%s\n' "$version"
}

install_from_source() {
  need npm
  local version
  version="${VERSION:-0.1.0-source}"
  echo "reviewbaton install: no published release found; building from source." >&2
  download "https://github.com/middiu/reviewbaton/archive/refs/heads/main.tar.gz" -o "$tmpdir/src.tar.gz"
  mkdir -p "$tmpdir/src"
  tar -xzf "$tmpdir/src.tar.gz" -C "$tmpdir/src" --strip-components=1
  if [ ! -f "$tmpdir/src/package-lock.json" ]; then
    echo "reviewbaton install: source archive is missing package-lock.json" >&2
    exit 1
  fi
  (cd "$tmpdir/src" && npm ci && npm run build) >&2
  mkdir -p "$HOME_DIR/versions/$version"
  cp -R "$tmpdir/src/dist" "$tmpdir/src/prompts" "$tmpdir/src/templates" \
    "$tmpdir/src/package.json" "$tmpdir/src/package-lock.json" \
    "$HOME_DIR/versions/$version/"
  (cd "$HOME_DIR/versions/$version" && npm ci --omit=dev) >&2
  printf '%s\n' "$version"
}

mkdir -p "$HOME_DIR/bin" "$HOME_DIR/prompts" "$HOME_DIR/versions" "$BIN_DIR"

installed_version=""
if [ -n "$VERSION" ]; then
  installed_version="$(install_from_release "$VERSION" "https://github.com/middiu/reviewbaton/releases/download/v${VERSION}")" || installed_version=""
fi
if [ -z "$installed_version" ]; then
  installed_version="$(install_from_release "$VERSION" "$RELEASE_BASE")" || installed_version=""
fi
if [ -z "$installed_version" ]; then
  installed_version="$(install_from_source)"
fi

cli="$HOME_DIR/versions/$installed_version/dist/cli.js"
if [ ! -f "$cli" ]; then
  # Some archives unpack with a nested directory.
  nested="$(find "$HOME_DIR/versions/$installed_version" -path '*/dist/cli.js' | head -n 1 || true)"
  if [ -n "$nested" ]; then
    cli="$nested"
  fi
fi
if [ ! -f "$cli" ]; then
  echo "reviewbaton install: dist/cli.js missing after install" >&2
  exit 1
fi

cat > "$HOME_DIR/bin/reviewbaton" <<EOF
#!/usr/bin/env bash
exec node "$cli" "\$@"
EOF
chmod 755 "$HOME_DIR/bin/reviewbaton"
ln -sfn "$HOME_DIR/bin/reviewbaton" "$BIN_DIR/reviewbaton"
printf '%s\n' "$installed_version" > "$HOME_DIR/current"

# Seed prompts only when missing.
prompt_src="$(dirname "$(dirname "$cli")")/prompts"
if [ ! -d "$prompt_src" ]; then
  prompt_src="$HOME_DIR/versions/$installed_version/prompts"
fi
for name in 01-ask-the-developer-agent.md 02-reviewer-prompt.md 03-fix-handoff.md; do
  if [ ! -f "$HOME_DIR/prompts/$name" ]; then
    if [ -f "$prompt_src/$name" ]; then
      cp "$prompt_src/$name" "$HOME_DIR/prompts/$name"
    else
      curl -fsSL "$REPO_RAW/prompts/$name" -o "$HOME_DIR/prompts/$name"
    fi
  fi
done

if [ ! -f "$HOME_DIR/config.json" ]; then
  cat > "$HOME_DIR/config.json" <<'EOF'
{
  "maxIterations": 3,
  "until": "no-p0-p1",
  "handoff": "HANDOFF.md"
}
EOF
fi

echo "Installed reviewbaton $installed_version"
echo "Launcher: $BIN_DIR/reviewbaton"
case ":$PATH:" in
  *":$BIN_DIR:"*) ;;
  *)
    echo "Add $BIN_DIR to PATH, then open a new terminal:"
    echo "  export PATH=\"$BIN_DIR:\$PATH\""
    ;;
esac
