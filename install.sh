#!/bin/sh
# Install Triflare Fx on Linux or macOS.
# Usage: curl -fsSL https://raw.githubusercontent.com/triflarejs/fx/latest/install.sh | sh
set -eu

DEFAULT_RELEASE_URL="https://github.com/triflarejs/fx/releases/download/manifest"

fail() {
  printf 'fx install: %s\n' "$*" >&2
  exit 1
}

usage() {
  cat <<'EOF'
Install Triflare Fx.

Usage:
  install.sh [version]

Arguments:
  version         Release version or channel (latest, beta, alpha, dev).
                  Defaults to latest. Uses FX_VERSION when no argument is given.

Environment:
  FX_HOME         Install root (default: ~/.fx). Installs to $FX_HOME/bin/fx.
  FX_RELEASE_URL  Release manifest base URL (default: GitHub Releases).
  FX_VERSION      Version to install when no argument is given.

Examples:
  curl -fsSL https://raw.githubusercontent.com/triflarejs/fx/latest/install.sh | sh
  curl -fsSL https://raw.githubusercontent.com/triflarejs/fx/latest/install.sh | sh -s -- 3.0.0
EOF
}

validate_url() {
  case "$2" in
    https://*) ;;
    http://*)
      if ! printf '%s\n' "$2" | awk '
        BEGIN { ok = 0 }
        /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:[0-9]+)?(\/|$)/ { ok = 1 }
        END { exit ok ? 0 : 1 }
      '; then
        fail "$1 must use HTTPS (HTTP is allowed only for localhost): $2"
      fi
      ;;
    *) fail "$1 must use HTTPS (HTTP is allowed only for localhost): $2" ;;
  esac
}

fetch_file_quiet() {
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL --retry 1 -A triflare-fx "$1" -o "$2"
  elif command -v wget >/dev/null 2>&1; then
    wget -q -U triflare-fx -O "$2" "$1"
  else
    fail "curl or wget is required to download Fx."
  fi
}

fetch_file() {
  url=$1
  dest=$2
  label=$3
  if [ -t 2 ] && [ -z "${FX_NO_SPINNER:-}" ] && [ "${TERM:-}" != "dumb" ]; then
    fetch_file_quiet "$url" "$dest" &
    fetch_pid=$!
    spin_i=0
    while kill -0 "$fetch_pid" 2>/dev/null; do
      case $((spin_i % 4)) in
        0) spin_frame='|' ;;
        1) spin_frame='/' ;;
        2) spin_frame='-' ;;
        *) spin_frame='\\' ;;
      esac
      printf '\r\033[2K%s %s' "$spin_frame" "$label" >&2
      spin_i=$((spin_i + 1))
      sleep 0.1 2>/dev/null || sleep 1
    done
    if wait "$fetch_pid"; then
      fetch_status=0
    else
      fetch_status=$?
    fi
    fetch_pid=""
    if [ "$fetch_status" -eq 0 ]; then
      printf '\r\033[2K%s %s\n' 'ok' "$label" >&2
    else
      printf '\r\033[2K' >&2
    fi
    return "$fetch_status"
  fi
  fetch_file_quiet "$url" "$dest"
}

parse_manifest() {
  awk -v target="$target" -v want="$selector" '
    function is_string(token) {
      return length(token) >= 2 && substr(token, 1, 1) == "\"" && substr(token, length(token), 1) == "\""
    }
    function unquote(token) {
      return substr(token, 2, length(token) - 2)
    }
    function fail(message) {
      print "fx install: " message > "/dev/stderr"
      exit 1
    }
    function find_end(pos, limit, opener, closer, depth) {
      depth = 0
      while (pos <= limit) {
        if (tok[pos] == opener) {
          depth++
        } else if (tok[pos] == closer) {
          depth--
          if (depth == 0) return pos
        }
        pos++
      }
      return 0
    }
    {
      source = source $0 "\n"
    }
    END {
      nt = 0
      instr = 0
      esc = 0
      cur = ""
      total = length(source)
      for (i = 1; i <= total; i++) {
        c = substr(source, i, 1)
        if (instr) {
          cur = cur c
          if (esc) {
            esc = 0
          } else if (c == "\\") {
            esc = 1
          } else if (c == "\"") {
            instr = 0
            tok[++nt] = cur
            cur = ""
          }
        } else if (c == "\"") {
          if (cur != "") {
            tok[++nt] = cur
            cur = ""
          }
          instr = 1
          cur = c
        } else if (c == "{" || c == "}" || c == "[" || c == "]" || c == ":" || c == ",") {
          if (cur != "") {
            tok[++nt] = cur
            cur = ""
          }
          tok[++nt] = c
        } else if (c == " " || c == "\t" || c == "\r" || c == "\n") {
          if (cur != "") {
            tok[++nt] = cur
            cur = ""
          }
        } else {
          cur = cur c
        }
      }
      if (cur != "") tok[++nt] = cur
      if (instr) fail("release manifest has invalid JSON.")

      schema = ""
      for (i = 1; i + 2 <= nt; i++) {
        if (tok[i] == "\"schemaVersion\"" && tok[i + 1] == ":") schema = tok[i + 2]
      }
      if (schema != "1") fail("release manifest has an unsupported schemaVersion.")

      latest = ""
      for (i = 1; i + 2 <= nt; i++) {
        if (tok[i] == "\"latest\"" && tok[i + 1] == ":" && is_string(tok[i + 2])) latest = unquote(tok[i + 2])
      }
      if (latest == "") fail("release manifest is missing latest.")
      if (want == "latest") want = latest
      channel_selector = (want == "alpha" || want == "beta" || want == "dev")

      release_array = 0
      for (i = 1; i + 2 <= nt; i++) {
        if (tok[i] == "\"releases\"" && tok[i + 1] == ":" && tok[i + 2] == "[") {
          release_array = i + 2
          break
        }
      }
      if (release_array == 0) fail("release manifest is missing releases.")
      array_end = find_end(release_array, nt, "[", "]")
      if (array_end == 0) fail("release manifest has invalid releases.")

      found = 0
      saw_yanked = ""
      i = release_array + 1
      while (i < array_end) {
        if (tok[i] != "{") {
          i++
          continue
        }
        release_end = find_end(i, array_end, "{", "}")
        if (release_end == 0) fail("release manifest has an invalid release.")
        version = ""
        channel = ""
        yanked = 0
        for (j = i + 1; j + 2 < release_end; j++) {
          if (tok[j] == "\"version\"" && tok[j + 1] == ":" && is_string(tok[j + 2])) version = unquote(tok[j + 2])
          if (tok[j] == "\"channel\"" && tok[j + 1] == ":" && is_string(tok[j + 2])) channel = unquote(tok[j + 2])
          if (tok[j] == "\"yanked\"" && tok[j + 1] == ":" && tok[j + 2] == "true") yanked = 1
        }
        matches = (version == want)
        if (channel_selector) {
          matches = (channel == want && version + 0 >= 3)
          if (matches && yanked) {
            saw_yanked = version
            matches = 0
          }
        }
        if (matches) {
          if (yanked) fail("Release " want " is yanked.")
          asset_url = ""
          sha = ""
          size = ""
          for (j = i + 1; j + 2 < release_end; j++) {
            if (tok[j] == "\"" target "\"" && tok[j + 1] == ":" && tok[j + 2] == "{") {
              asset_end = find_end(j + 2, release_end, "{", "}")
              if (asset_end == 0) fail("release manifest has an invalid asset.")
              for (k = j + 3; k + 2 < asset_end; k++) {
                if (tok[k] == "\"url\"" && tok[k + 1] == ":" && is_string(tok[k + 2])) {
                  asset_url = unquote(tok[k + 2])
                } else if (tok[k] == "\"sha256\"" && tok[k + 1] == ":" && is_string(tok[k + 2])) {
                  sha = unquote(tok[k + 2])
                } else if (tok[k] == "\"size\"" && tok[k + 1] == ":") {
                  size = tok[k + 2]
                }
              }
            }
          }
          if (asset_url == "" || sha == "" || size == "") fail("Release " want " has no binary for " target ".")
          print version
          print asset_url
          print sha
          print size
          found = 1
          break
        }
        i = release_end + 1
      }
      if (!found) {
        if (channel_selector && saw_yanked != "") fail("Release " saw_yanked " is yanked.")
        fail("No release matches \"" want "\".")
      }
    }
  ' "$1"
}

selector="${1:-${FX_VERSION:-latest}}"
if [ "$selector" = "-h" ] || [ "$selector" = "--help" ]; then
  usage
  exit 0
fi
if [ "$#" -gt 1 ]; then
  fail "Too many arguments. Run: install.sh --help"
fi
case "$selector" in
  latest | dev | alpha | beta) ;;
  '') fail "Version must not be empty." ;;
  *[!0-9A-Za-z.+-]*) fail "Invalid version: $selector. Use latest or an exact version such as 3.0.0." ;;
  *)
    case "$selector" in
      [0-9]*.[0-9]*.[0-9]*) ;;
      *) fail "Invalid version: $selector. Use latest or an exact version such as 3.0.0." ;;
    esac
    ;;
esac

libc=""
case "$(uname -s)" in
  Linux)
    os=linux
    if ls /lib/ld-musl-*.so.1 >/dev/null 2>&1; then
      libc="-musl"
    elif command -v ldd >/dev/null 2>&1 && ldd --version 2>&1 | grep -qi musl; then
      libc="-musl"
    fi
    ;;
  Darwin) os=darwin ;;
  *)
    fail "Unsupported operating system: $(uname -s). Download the Windows .exe from GitHub Releases for Windows."
    ;;
esac
case "$(uname -m)" in
  x86_64 | amd64) arch=x64 ;;
  arm64 | aarch64) arch=arm64 ;;
  *) fail "Unsupported CPU architecture: $(uname -m)." ;;
esac
target="$os-$arch$libc"

if [ -n "${FX_HOME:-}" ]; then
  home=$FX_HOME
elif [ -n "${HOME:-}" ]; then
  home=$HOME/.fx
else
  fail "HOME is not set. Set FX_HOME to an install directory."
fi
home=${home%/}
if [ -z "$home" ]; then
  home=/
fi
bin_dir="$home/bin"
bin_path="$bin_dir/fx"

base="${FX_RELEASE_URL:-$DEFAULT_RELEASE_URL}"
base=${base%/}
validate_url "Release URL" "$base"
manifest_url="${base}/manifest.json"

manifest_tmp=$(mktemp "${TMPDIR:-/tmp}/fx-manifest.XXXXXX") || fail "Could not create a temporary file."
asset_tmp=""
fetch_pid=""
cleanup() {
  if [ -n "${fetch_pid:-}" ]; then
    kill "$fetch_pid" 2>/dev/null || true
    wait "$fetch_pid" 2>/dev/null || true
    fetch_pid=""
  fi
  rm -f "$manifest_tmp" || true
  if [ -n "$asset_tmp" ]; then
    rm -f "$asset_tmp" || true
  fi
}
trap cleanup 0 HUP INT TERM

if ! fetch_file "$manifest_url" "$manifest_tmp" "Downloading release manifest..."; then
  fail "Could not download $manifest_url."
fi
if ! parsed=$(parse_manifest "$manifest_tmp"); then
  exit 1
fi
version=$(printf '%s\n' "$parsed" | sed -n '1p')
asset_url=$(printf '%s\n' "$parsed" | sed -n '2p')
sha256=$(printf '%s\n' "$parsed" | sed -n '3p')
size=$(printf '%s\n' "$parsed" | sed -n '4p')

validate_url "Asset URL" "$asset_url"
case "$size" in
  '' | *[!0-9]*) fail "Release manifest has an invalid size for Fx $version." ;;
esac
case "$sha256" in
  '' | *[!0-9a-fA-F]*) fail "Release manifest has an invalid SHA-256 for Fx $version." ;;
esac
if [ "${#sha256}" -ne 64 ]; then
  fail "Release manifest has an invalid SHA-256 for Fx $version."
fi

mkdir -p "$bin_dir" || fail "Could not create $bin_dir."
asset_tmp=$(mktemp "$bin_dir/.fx-install.XXXXXX") || fail "Could not create a temporary file in $bin_dir."
if ! fetch_file "$asset_url" "$asset_tmp" "Downloading Fx $version..."; then
  fail "Could not download $asset_url."
fi

actual_size=$(wc -c < "$asset_tmp" | awk '{ print $1 }')
if [ "$actual_size" != "$size" ]; then
  fail "Size mismatch for Fx $version: expected $size bytes, got $actual_size."
fi

if command -v sha256sum >/dev/null 2>&1; then
  actual_sha=$(sha256sum "$asset_tmp" | awk '{ print $1 }')
elif command -v shasum >/dev/null 2>&1; then
  actual_sha=$(shasum -a 256 "$asset_tmp" | awk '{ print $1 }')
elif command -v openssl >/dev/null 2>&1; then
  actual_sha=$(openssl dgst -sha256 "$asset_tmp" | awk '{ print $NF }')
else
  fail "sha256sum, shasum, or openssl is required to verify the download."
fi
actual_sha=$(printf '%s' "$actual_sha" | tr 'A-F' 'a-f')
expected_sha=$(printf '%s' "$sha256" | tr 'A-F' 'a-f')
if [ "$actual_sha" != "$expected_sha" ]; then
  fail "Checksum mismatch for Fx $version. The download was not installed."
fi

chmod 755 "$asset_tmp"
smoke=$(FX_LAUNCHED=1 "$asset_tmp" --version 2>/dev/null || true)
if [ "$smoke" != "$version" ]; then
  detail=$(FX_LAUNCHED=1 "$asset_tmp" --version 2>&1 >/dev/null | head -n 1 || true)
  case "$detail" in
    *libstdc++* | *libgcc_s*)
      if [ -f /etc/alpine-release ]; then
        fail "Fx $version needs the C++ runtime on this system. Run: apk add libstdc++"
      fi
      fail "Fx $version needs the C++ runtime on this system (libstdc++ and libgcc). Install them, then run the installer again."
      ;;
    *libatomic*)
      fail "Fx $version needs libatomic on this system (libatomic.so.1). Install it, then run the installer again."
      ;;
  esac
  fail "The downloaded Fx $version binary does not run on $target${detail:+: $detail}"
fi

existed=0
if [ -e "$bin_path" ]; then
  existed=1
fi
if ! mv -f "$asset_tmp" "$bin_path"; then
  fail "Could not install $bin_path."
fi
asset_tmp=""

if [ "$existed" -eq 1 ]; then
  printf 'Updated Fx %s (%s) at %s\n' "$version" "$target" "$bin_path"
else
  printf 'Installed Fx %s (%s) at %s\n' "$version" "$target" "$bin_path"
fi

case ":${PATH:-}:" in
  *":$bin_dir:"*) ;;
  *)
    printf '\nAdd Fx to your PATH:\n  export PATH="%s:$PATH"\n' "$bin_dir"
    ;;
esac
