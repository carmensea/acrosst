#!/bin/bash
# Stream Google Takeout zip parts and keep only the *.json photo sidecars, so the photos never touch disk.
#
# 1. On the Takeout download page in Chrome, open DevTools (Cmd-Opt-I) → Network tab.
# 2. Click "Download" on part 1, then cancel the download in Chrome.
# 3. In Network, right-click the request to takeout.google.com/takeout/download → Copy → Copy as cURL.
# 4. Paste it into a file, e.g. ~/Downloads/takeout-curl.txt. It holds your session cookie: do not share it.
# 5. tools/takeout-sidecars.sh ~/Downloads/takeout-curl.txt 35 ~/Downloads/photos-sidecars
#
# Re-run to resume: finished parts are skipped. Then drop the output folder on acrosst.
set -euo pipefail
cmd=${1:?saved curl command file} parts=${2:?number of parts} out=${3:?output dir}
mkdir -p "$out"
# the part index lives in the URL as i=<n>; mark it so each run can swap it in
template=$(sed -E 's/([?&]i=)[0-9]+/\1__PART__/' "$cmd")
grep -q __PART__ <<<"$template" || { echo "no i=<n> part index found in the URL in $cmd"; exit 1; }

curl() {
  local a args=()
  for a in "$@"; do args+=("${a//__PART__/$part}"); done
  command curl -sSL --fail "${args[@]}" | bsdtar -xf - -C "$out" --include '*.json'
}

for ((part = 0; part < parts; part++)); do
  [ -f "$out/.done-$part" ] && continue
  echo "part $((part + 1)) of ${parts}..."
  eval "$template"
  touch "$out/.done-$part"
done
echo "done: $(find "$out" -name '*.json' | wc -l | tr -d ' ') json files in $out"
