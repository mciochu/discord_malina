#!/usr/bin/env bash
# Install only the reviewed command-only gateway, not the full Discord bot.
set -euo pipefail
mode=${1:?stage or activate}
sha=${2:?reviewed commit}
guild=${3:?explicit Discord guild ID}
[[ $sha =~ ^[0-9a-f]{40}$ && $guild =~ ^[1-9][0-9]{16,19}$ ]]
test "$(git rev-parse HEAD)" = "$sha"
test -z "$(git status --porcelain)"
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
base=/opt/malina-commands/releases
dest=$base/$sha
unit=malina-commands.service
node=/usr/local/lib/malina/node
list=(src/song-request.js src/live/discord.js src/live/ranking-discord.js src/live/live-announcement-discord.js src/live/youtube.js src/live/room.js src/brain-jokes.js src/brain-jokes-manifest.json web/brain-joke-intent.js web/brain-conversation.js web/brain-knowledge.js web/brain-game-data.js web/brain-game-facts.js web/brain-topics.js src/brain-live.js web/brain.js web/brain-responses.js web/brain-help.js web/brain-faq.js web/brain-social.js web/brain-composer.js src/genshin-news.js src/natural-config.js src/natural-live.js web/natural.js web/natural-cards.js package.json package-lock.json src/command-only.js src/genshin-community.js src/genshin-quiz-live.js src/genshin-tools.js src/modules/genshin.js web/genshin-channels.js src/config.js src/policy.js src/store.js src/genshin.js src/stream-studio.js src/slash-registry.js src/enka-profile.js src/enka-catalog.js src/enka-sync.js src/enka-index.json web/command-catalog.js web/lab.js web/simulations.js)
if git ls-tree -r "$sha" -- "${list[@]}"|grep '^120000';then exit 1;fi
mkdir "$tmp/site"
git archive "$sha" -- "${list[@]}"|tar -xf - -C "$tmp/site"
# Local reviewed source data is not redistributed in Git. Its exact bytes are
# verified against the committed manifest before activation.
mkdir -p "$tmp/site/data"
install -m 644 data/brain-jokes.json "$tmp/site/data/brain-jokes.json"
(cd "$tmp/site"; "$node" --input-type=module -e "import {localJokes,jokeStats} from './src/brain-jokes.js';if(localJokes.length!==jokeStats.count)throw Error('Missing reviewed joke corpus');console.log('Reviewed jokes:',localJokes.length);")
(cd "$tmp/site"; npm ci --no-fund --no-audit --ignore-scripts; "$node" --check src/command-only.js; "$node" --input-type=module -e "await import('./src/live/discord.js');await import('./src/natural-live.js');await import('./src/natural-config.js');await import('./src/genshin.js');await import('./src/stream-studio.js');await import('./src/genshin-quiz-live.js');")
echo "Isolated command gateway stage passed."
[[ $mode == stage ]] && exit 0
[[ $mode == activate ]]
test "$(git ls-remote --heads origin refs/heads/malina/panel-preview|cut -f1)" = "$sha"
test ! -e "$dest"
if [[ -f /etc/systemd/system/$unit ]];then cp "/etc/systemd/system/$unit" "$tmp/previous.unit";fi
active=$(readlink /srv/malina/active)
bot=$(systemctl show discord-bot.service -p MainPID --value)
test "$bot" -gt 0
cat > "$tmp/$unit" <<UNIT
[Unit]
Description=Malina opt-in Discord commands only
After=network-online.target
Wants=network-online.target
StartLimitIntervalSec=120
StartLimitBurst=3

[Service]
Type=simple
DynamicUser=yes
Group=malina-natural
RuntimeDirectory=malina-natural
RuntimeDirectoryMode=0750
StateDirectory=malina-commands
StateDirectoryMode=0700
WorkingDirectory=/var/lib/malina-commands
LoadCredential=bot.env:/home/ubuntu/projects/discord-bot/.env
Environment=MALINA_COMMAND_GUILD=$guild
ExecStart=$node --env-file=\${CREDENTIALS_DIRECTORY}/bot.env $dest/src/command-only.js
Restart=on-failure
RestartSec=10
UMask=0077
NoNewPrivileges=true
PrivateTmp=true
PrivateDevices=true
ProtectSystem=strict
ProtectHome=true
ProtectKernelTunables=true
ProtectKernelModules=true
ProtectControlGroups=true
ProtectKernelLogs=true
ProtectClock=true
ProtectHostname=true
ProtectProc=invisible
RestrictSUIDSGID=true
RestrictNamespaces=true
LockPersonality=true
RestrictRealtime=true
CapabilityBoundingSet=
RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6 AF_NETLINK
LimitCORE=0
MemoryMax=256M

[Install]
WantedBy=multi-user.target
UNIT
getent group malina-natural >/dev/null || sudo -n groupadd --system malina-natural
sudo -n install -d -o root -g root -m 755 "$base" "$dest"
sudo -n cp -R --no-preserve=mode,ownership "$tmp/site/." "$dest/"
sudo -n chmod -R u=rwX,go=rX "$dest"
diff -qr "$tmp/site" "$dest"
sudo -n install -o root -g root -m 644 "$tmp/$unit" "/etc/systemd/system/$unit"
sudo -n systemctl daemon-reload
since=$(date '+%Y-%m-%d %H:%M:%S')
sudo -n systemctl enable "$unit"
sudo -n systemctl restart "$unit"
healthy=0
for i in $(seq 1 20); do
 invocation=$(systemctl show "$unit" -p InvocationID --value)
 if [[ -n "$invocation" ]] && journalctl _SYSTEMD_INVOCATION_ID="$invocation" --no-pager -o cat | grep -q 'COMMAND ONLY READY';then healthy=1;break;fi
 sleep 1
done
if [[ $healthy != 1 ]];then
 journalctl -u "$unit" -n 25 --no-pager -o cat
 if [[ -f "$tmp/previous.unit" ]];then sudo -n install -m 644 "$tmp/previous.unit" "/etc/systemd/system/$unit";sudo -n systemctl daemon-reload;sudo -n systemctl restart "$unit";else sudo -n systemctl disable --now "$unit";fi
 echo 'Command gateway did not become ready; restored previous service if available.' >&2
 exit 1
fi
test "$(readlink /srv/malina/active)" = "$active"
test "$(systemctl show discord-bot.service -p MainPID --value)" = "$bot"
systemctl is-active "$unit" discord-bot.service malina-dashboard.service
journalctl -u "$unit" -n 12 --no-pager -o cat
echo 'Original bot unchanged.'
