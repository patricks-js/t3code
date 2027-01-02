#!/usr/bin/env bash
# Copies p3/themes into the P3 Code on this computer. Then pick one in Settings > Appearance; an
# open app picks up later changes by itself.
#
#   p3/theme.sh              repository -> app
#   p3/theme.sh --pull       app -> repository, for themes edited inside the app
#   p3/theme.sh --settings   also fills in p3/settings/settings.json, only where nothing is set yet
#                            (close the app first)
set -euo pipefail
repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
userdata="${T3CODE_HOME:-$HOME/.p3-code}/userdata"
mode="${1:-}"
case "$mode" in "" | --pull | --settings) ;; *) sed -n '2,10s/^# \{0,1\}//p' "$0" >&2; exit 2 ;; esac

check() { node -e 'JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8"))' "$1"; }

mkdir -p "$userdata/themes"
for ours in "$repo"/p3/themes/*.json; do
  name="$(basename "$ours")"
  live="$userdata/themes/$name"
  if [[ "$mode" == --pull ]]; then
    [[ -e "$live" ]] || continue
    from="$live" to="$ours"
  else
    from="$ours" to="$live"
  fi
  check "$from"
  cp "$from" "$to.tmp" && mv "$to.tmp" "$to"
  echo "${name%.json}: copied to $to"
done

if [[ "$mode" == --settings ]]; then
  node - "$repo/p3/settings/settings.json" "$userdata/settings.json" <<'JS'
const fs = require("node:fs");
const [defaultsFile, file] = process.argv.slice(2);
const now = new Date().toISOString();
const defaults = JSON.parse(fs.readFileSync(defaultsFile, "utf8").replaceAll("__NOW__", now));
// A settings file that does not parse stops here instead of being replaced.
const current = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
const added = Object.keys(defaults).filter((key) => !(key in current));
if (added.length > 0) {
  fs.writeFileSync(`${file}.tmp`, `${JSON.stringify({ ...defaults, ...current }, null, 2)}\n`);
  fs.renameSync(`${file}.tmp`, file);
}
console.log(`settings: ${added.length === 0 ? "nothing to add" : `added ${added.join(", ")}`}`);
JS
fi
