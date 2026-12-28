#!/usr/bin/env bash
# Run as the project owner. Only the explicit activate step uses sudo.
set -euo pipefail
mode=${1:?stage or activate}
sha=${2:?reviewed commit hash}
host=${3:?https host name}
[[ $sha =~ ^[0-9a-f]{40}$ && $host =~ ^[a-z0-9.-]+$ && $host != -* ]]
test "$(git rev-parse "$sha^{tree}")" = "$(git rev-parse HEAD^{tree})"
test -z "$(git status --porcelain)"
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
base=/opt/malina-panel/releases
dest=$base/$sha
unit=malina-dashboard.service
override=/etc/systemd/system/$unit.d/40-preview.conf
node=/usr/local/lib/malina/node
list=(web src/live/chat-log.js src/live/chat-audit.js src/live/analytics.js src/live/notices.js src/live/quota.js src/live/engine.js src/live/room.js src/live/store.js src/live/refresh.js src/live/http.js src/live/tiktok.js src/live/youtube.js src/live/provider src/natural-config.js package.json src/dashboard.js src/ipc.js src/oauth.js src/policy.js src/sessions.js src/channel-order.js src/templates.js src/modules/manifest.json src/preview.js src/scope.js src/enka-profile.js src/enka-catalog.js src/enka-sync.js src/enka-index.json)
if git ls-tree -r "$sha" -- "${list[@]}"|grep '^120000';then exit 1;fi
mkdir "$tmp/site"
git archive "$sha" -- "${list[@]}" | tar -xf - -C "$tmp/site"
test ! -e "$tmp/site/src/index.js"
(cd "$tmp/site/src/live/provider"; npm ci --no-fund --no-audit --ignore-scripts; "$node" --input-type=module -e "import './tiktok.js'")
(cd "$tmp/site"; "$node" --input-type=module <<'JS'
import {createPanel} from './src/dashboard.js';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const web=createPanel({origin:'https://staging.invalid',clientId:'123456789012345678',oauth:{ready:()=>true},bot:()=>{throw Error('no bot in staging')}});
web.listen(0,'127.0.0.1');
await once(web,'listening');
const {request}=await import('node:http');
for(const path of ['/','/app.js','/style.css','/tiktok-integration.js','/tiktok-studio.js','/testy','/testy/gallery.css','/testy/gallery.js','/testy/malina.png','/testy/tabler','/testy/tabler.css','/testy/tabler.js','/testy/shadcn','/testy/shadcn.css','/testy/shadcn.js','/testy/uiverse','/testy/uiverse.css','/testy/uiverse.js','/testy/control','/testy/control.css','/testy/control.js','/testy/mobile','/testy/mobile.css','/testy/mobile.js','/tiktok-announcements.js','/live','/listen?id=legacy','/song-request','/overlay','/overlay.js','/overlay.css','/live.js','/live-player.js','/live-language.js','/live.css','/natural-panel.js','/natural-cards.js','/natural.js','/brain.js','/brain-responses.js','/brain-help.js','/brain-faq.js','/brain-social.js','/brain-composer.js','/brain-joke-intent.js','/brain-conversation.js','/brain-knowledge.js','/brain-game-data.js','/brain-game-facts.js','/brain-topics.js','/natural.css','/command-catalog.js','/command-guide.js','/drafts.css','/simulations.js','/blueprints.js','/playground.js','/lab.js','/events.js','/drafts.js','/src/channel-order.js','/assets/malina.png','/api/session']){
 const status=await new Promise((ok,fail)=>request({host:'127.0.0.1',port:web.address().port,path,headers:{host:'staging.invalid'}},r=>{r.resume();ok(r.statusCode)}).on('error',fail).end());
 assert.equal(status,200,path);
}
web.close();
JS
)
echo "Standalone WWW smoke passed for $sha"
if [[ $mode == stage ]];then exit 0;fi
[[ $mode == activate ]]
test "$(git ls-remote --heads origin refs/heads/malina/panel-preview|cut -f1)" = "$sha"
active=$(readlink /srv/malina/active)
bot=$(systemctl show discord-bot -p MainPID --value)
test "$bot" -gt 0
systemctl is-active --quiet "$unit"
getent group malina-natural >/dev/null
printf '[Service]\nSupplementaryGroups=malina-natural\nRuntimeDirectory=malina-live\nRuntimeDirectoryMode=0711\nEnvironment=MALINA_LIVE_GID=%s\nExecStart=\nExecStart=%s %s/src/dashboard.js\n' "$(getent group malina-natural | cut -d: -f3)" "$node" "$dest" >"$tmp/preview.conf"
if [[ -f $override ]];then
 grep -Eq '^ExecStart=/usr/local/lib/malina/node /opt/malina-panel/releases/[a-f0-9]{40}/src/dashboard.js$' "$override"
 cp "$override" "$tmp/prev"
fi
test ! -e "$dest"
sudo -n install -d -o root -g root -m 755 "$base" "$(dirname "$override")" "$dest"
# Source only contains a fixed list of tracked files. Never copy secrets or bot code.
sudo -n cp -R --no-preserve=mode,ownership "$tmp/site/." "$dest/"
sudo -n chmod -R u=rwX,go=rX "$dest"
diff -qr "$tmp/site" "$dest"
rollback(){
 echo 'Web check failed. Restoring previous web launch configuration.' >&2
 if [[ -f $tmp/prev ]];then sudo -n install -m 644 "$tmp/prev" "$override";else sudo -n rm -f -- "$override";fi
 sudo -n systemctl daemon-reload
 sudo -n systemctl restart "$unit"
}
trap 'echo "Release check failed on line $LINENO" >&2; trap - ERR; rollback; exit 1' ERR
sudo -n install -o root -g root -m 644 "$tmp/preview.conf" "$override"
sudo -n systemctl daemon-reload
sudo -n systemctl restart "$unit"
# listen() creates the socket before its callback sets the command group's ownership and mode.
# The same event loop may still be loading the TikTok provider at this point.
socket=/run/malina-live/panel.sock
for i in {1..60}; do
 if [[ -S $socket && $(stat -c '%a:%G' "$socket" 2>/dev/null) == 660:malina-natural ]]; then break; fi
 sleep 0.25
done
test -S "$socket"
test "$(stat -c '%a:%G' "$socket")" = "660:malina-natural"
url="https://$host"
curl --fail --retry 8 --retry-all-errors --retry-delay 1 --max-time 6 -sS "$url/api/session" | grep -Fx '{"loggedIn":false,"oauth":true}'
curl -fsS --max-time 8 "$url/song-request" | cmp - "$dest/web/live.html"
curl -fsS --max-time 8 "$url/api/live/me" | grep -Fx '{"loggedIn":false,"oauth":true}'
test "$(curl -sS --max-time 8 -H "Origin: $url" -H 'Content-Type: application/json' --data '{"op":"request","q":""}' -o /dev/null -w '%{http_code}' "$url/api/live/public")" = 401
for file in app.js style.css tiktok-integration.js tiktok-studio.js overlay.js overlay.css live.js live-language.js live-player.js live.css natural-panel.js natural-cards.js natural.js brain.js brain-responses.js brain-help.js brain-faq.js brain-social.js brain-composer.js brain-joke-intent.js brain-conversation.js brain-knowledge.js brain-game-data.js brain-game-facts.js brain-topics.js natural.css command-catalog.js command-guide.js blueprints.js drafts.js simulations.js playground.js lab.js events.js drafts.css assets/malina.png;do
 curl -fsS --max-time 10 "$url/$file"|cmp - "$dest/web/$file"
done
test "$(curl -sS --max-time 8 -o /dev/null -w '%{http_code}' "$url/auth/discord")" = 303
test "$(curl -sS --max-time 8 -H "Origin: $url" -H 'Content-Type: application/json' --data '{}' -o /dev/null -w '%{http_code}' "$url/api/guilds/123456789012345678/draft")" = 401
test "$(curl -sS --max-time 8 -H "Origin: $url" -H 'Content-Type: application/json' --data '{}' -o /dev/null -w '%{http_code}' "$url/api/stream-relay")" = 404
test "$(readlink /srv/malina/active)" = "$active"
test "$(systemctl show discord-bot -p MainPID --value)" = "$bot"
systemctl is-active "$unit" discord-bot malina-https
trap - ERR
echo "WWW OK. Bot PID $bot unchanged. Active release $active unchanged."
