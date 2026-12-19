#!/usr/bin/env bash
# The baseline is approved independently from GitHub main and owned by root.
set -Eeuo pipefail
umask 077
export PATH=/usr/local/lib/malina:/usr/bin:/bin
export GIT_TERMINAL_PROMPT=0
ROOT=/srv/malina
cd "$ROOT"
exec 9>deploy.lock
flock -n 9 || exit 0
mkdir -p releases
chmod 755 releases
if [[ ! -d source.git ]]; then
  git clone --quiet --bare --single-branch --branch main https://github.com/mciochu/discord_malina.git source.git
fi
git_src(){ git --git-dir="$ROOT/source.git" "$@"; }
git_src fetch --quiet origin refs/heads/main
sha=$(git_src rev-parse FETCH_HEAD)
core=$(cat /etc/malina/core)
[[ "$core" =~ ^[0-9a-f]{40}$ && "$sha" =~ ^[0-9a-f]{40}$ ]]
if [[ "${1:-}" == "--baseline" ]]; then sha=$core; fi
current=$(readlink active || true)
[[ "$current" != "releases/$sha" ]] || exit 0
if ! git_src merge-base --is-ancestor "$core" "$sha" || ! git_src diff --quiet "$core" "$sha" -- . ':!web/' ':!src/modules/' ':!test/' ':!README.md'; then
  echo "Core change pending review: $sha"
  exit 0
fi
stage=$(mktemp -d "$ROOT/releases/.stage.XXXXXX")
cleanup(){
  if [[ "$stage" == "$ROOT"/releases/.stage.* && -d "$stage" ]]; then rm -rf -- "$stage"; fi
}
trap cleanup EXIT
git_src archive "$sha" | tar -xf - -C "$stage"
(
  cd "$stage"
  npm ci --no-fund --no-audit --ignore-scripts
  npm run verify
)
if find "$stage/src" "$stage/web" -type l -print -quit | grep -q .; then exit 1; fi
chmod -R u=rwX,go=rX "$stage"
if [[ ! -d "releases/$sha" ]]; then mv "$stage" "releases/$sha"; fi
if [[ -n "$current" ]]; then ln -sfn "$current" previous.next; mv -Tf previous.next previous; fi
ln -sfn "releases/$sha" active.next
mv -Tf active.next active
echo "Active release $sha"
previous=$(readlink previous || true)
for dir in releases/*; do
  [[ -d "$dir" && ! -L "$dir" ]] || continue
  name=${dir##*/}
  [[ "$name" =~ ^[0-9a-f]{40}$ ]] || continue
  [[ "$name" == "$sha" || "$name" == "$core" || "$dir" == "$previous" ]] && continue
  rm -rf -- "$dir"
done
