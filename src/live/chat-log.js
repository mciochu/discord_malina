import { appendFileSync, chmodSync, mkdirSync, readdirSync, statSync, statfsSync, constants } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

// Local-only, append-only JSON Lines archive. Never served by the HTTP router.
// Never expire or delete archived files. Low disk space pauses writes, not playback.
const ownFile = /^\d{4}-\d{2}-\d{2}__[a-z0-9_-]{1,32}__[a-f0-9]{20}__\d{4}\.jsonl$/;
const MiB = 1024 * 1024;
export function chatArchive(
  dir,
  {
    now = Date.now,
    partBytes = 8 * MiB,
    reserveBytes = 512 * MiB,
    warn = () => console.warn('Malina LIVE chat archive unavailable'),
  } = {}
) {
  let checked = -Infinity,
    available = 0,
    retryAt = 0,
    lastWarning = -Infinity;
  const parts = new Map();
  const report = () => {
    if (now() - lastWarning >= 60000) {
      lastWarning = now();
      warn();
    }
  };
  function lastPart(base) {
    const name = readdirSync(dir, { withFileTypes: true })
      .filter((x) => x.isFile() && ownFile.test(x.name) && x.name.startsWith(base))
      .map((x) => x.name)
      .sort()
      .at(-1);
    return name
      ? { index: Number(name.slice(-10, -6)), size: statSync(join(dir, name)).size }
      : { index: 0, size: 0 };
  }
  function checkDisk(extra = 0) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    chmodSync(dir, 0o700);
    checked = now();
    const disk = statfsSync(dir);
    available = disk.bavail * disk.bsize - reserveBytes;
    return available >= extra;
  }
  return {
    write({ profile, broadcast, session, event }) {
      if (!dir || event.type !== 'chat' || now() < retryAt) return false;
      try {
        const at = Number.isFinite(event.at) ? event.at : now();
        const day = new Date(at).toISOString().slice(0, 10);
        const handle =
          String(profile || 'unknown')
            .toLowerCase()
            .replace(/[^a-z0-9_-]/g, '_')
            .slice(0, 32) || 'unknown';
        const live = String(broadcast || session || 'unknown').slice(0, 128);
        const key = createHash('sha256')
          .update(handle + '\0' + live)
          .digest('hex')
          .slice(0, 20);
        const base = day + '__' + handle + '__' + key + '__';
        const line =
          JSON.stringify({
            at: new Date(at).toISOString(),
            profile: handle,
            live,
            user: String(event.name || '').slice(0, 128),
            text: String(event.logText ?? event.text ?? ''),
          }) + '\n';
        const size = Buffer.byteLength(line);
        if (size > partBytes) {
          report();
          return false;
        }
        if (now() - checked >= 60000 || available < size) {
          if (!checkDisk(size)) {
            retryAt = now() + 60000;
            report();
            return false;
          }
        }
        let p = parts.get(base);
        if (!p) p = lastPart(base);
        if (p.size + size > partBytes) p = { index: p.index + 1, size: 0 };
        if (p.index > 9999) {
          report();
          return false;
        }
        const file = join(dir, base + String(p.index).padStart(4, '0') + '.jsonl');
        appendFileSync(file, line, {
          mode: 0o600,
          flag: constants.O_CREAT | constants.O_APPEND | constants.O_WRONLY | constants.O_NOFOLLOW,
        });
        p.size += size;
        available -= size;
        parts.set(base, p);
        if (parts.size > 128) parts.delete(parts.keys().next().value);
        return true;
      } catch {
        retryAt = now() + 60000;
        report();
        return false;
      }
    },
    maintain() {
      if (!dir || now() < retryAt || now() - checked < 60000) return;
      try {
        if (!checkDisk()) {
          retryAt = now() + 60000;
          report();
        }
      } catch {
        retryAt = now() + 60000;
        report();
      }
    },
  };
}
