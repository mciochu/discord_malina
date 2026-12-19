#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
cd /home/ubuntu/projects/discord-bot
export PATH=/home/ubuntu/.nvm/versions/node/v22.18.0/bin:/usr/bin:/bin
export GIT_TERMINAL_PROMPT=0
ROOT=/home/ubuntu/projects/discord-bot-runtime
mkdir -p "$ROOT/releases" data
exec 9>"$ROOT/deploy.lock"
flock -n 9 || exit 0
status(){
  node -e 'const fs=require("fs");const p="data/deploy-status.json";fs.writeFileSync(p+".tmp",JSON.stringify({state:process.argv[1],detail:process.argv[2],updatedAt:new Date().toISOString()},null,2),{mode:0o600});fs.renameSync(p+".tmp",p)' "$1" "$2"
}
stage=''
cleanup(){ if [[ -n "$stage" && -d "$stage" ]]; then rm -rf -- "$stage"; fi; }
trap cleanup EXIT
trap 'status error "Wdrożenie nie powiodło się; aktywna wersja zachowana."' ERR
git fetch --quiet origin main
sha=$(git rev-parse origin/main)
current=$(readlink "$ROOT/active" || true)
if [[ "$current" == "releases/$sha" ]]; then exit 0; fi
if [[ -f "$ROOT/hold" ]] && [[ "$(cat "$ROOT/hold")" == "$sha" ]]; then exit 0; fi
# Stable processes must not be changed automatically.
for f in src/index.js src/config.js src/module-host.js src/dashboard.js scripts/deploy.sh deploy/discord-bot.service deploy/malina-dashboard.service deploy/malina-deploy.service deploy/malina-deploy.timer; do
  if ! git show "$sha:$f" | cmp -s - "$f"; then
    status pending-core "Zmiana rdzenia wymaga kontrolowanego wdrożenia: $f"
    printf '%s\n' "$sha" > "$ROOT/hold"
    exit 0
  fi
done
status testing "Testowanie wersji ${sha:0:12}"
stage=$(mktemp -d "$ROOT/releases/.stage.XXXXXX")
git archive "$sha" | tar -xf - -C "$stage"
(cd "$stage" && npm ci --no-fund --no-audit && npm run verify)
target="$ROOT/releases/$sha"
if [[ ! -d "$target" ]]; then mv "$stage" "$target"; stage=''; fi
if [[ -n "$current" ]]; then ln -sfn "$current" "$ROOT/previous.next"; mv -Tf "$ROOT/previous.next" "$ROOT/previous"; fi
ln -sfn "releases/$sha" "$ROOT/active.next"
mv -Tf "$ROOT/active.next" "$ROOT/active"
status active "Aktywna wersja ${sha:0:12}"
# Only delete generated release directories, not working files or data.
previous=$(readlink "$ROOT/previous" || true)
for dir in "$ROOT"/releases/*; do
  [[ -d "$dir" && ! -L "$dir" ]] || continue
  name=${dir##*/}
  [[ "$name" =~ ^[0-9a-f]{40}$ ]] || continue
  [[ "releases/$name" == "releases/$sha" || "releases/$name" == "$previous" ]] && continue
  rm -rf -- "$dir"
done
