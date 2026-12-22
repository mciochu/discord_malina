import {
  appendFileSync,
  chmodSync,
  mkdirSync,
  readdirSync,
  statSync,
  statfsSync,
  unlinkSync,
  constants,
} from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

// Local-only, bounded JSON Lines archive. Never served by the HTTP router.
// A missing disk or full archive must not interrupt the live connection.
const ownFile = /^\d{4}-\d{2}-\d{2}__[a-z0-9_-]{1,32}__[a-f0-9]{20}__\d{4}\.jsonl$/;
const MiB = 1024 * 1024;
export function chatArchive(
  dir,
  {
    now = Date.now,
    maxBytes = 256 * MiB,
    partBytes = 8 * MiB,
    days = 90,
    reserveBytes = 512 * MiB,
    warn = () => console.warn('Malina LIVE chat archive unavailable'),
  } = {}
) {
  let checked = -Infinity,
    bytes = 0,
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
  function files() {
    return readdirSync(dir, { withFileTypes: true })
      .filter((x) => x.isFile() && ownFile.test(x.name))
      .map((x) => ({
        name: x.name,
        ...(() => {
          const s = statSync(join(dir, x.name));
          return { size: s.size, time: s.mtimeMs };
        })(),
      }))
      .sort((a, b) => a.time - b.time || a.name.localeCompare(b.name));
  }
  function prune(extra = 0) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    chmodSync(dir, 0o700);
    const entries = files();
    bytes = entries.reduce((n, x) => n + x.size, 0);
    for (const entry of entries) {
      if (now() - entry.time <= days * 86400000 && bytes + extra <= maxBytes) continue;
      unlinkSync(join(dir, entry.name));
      bytes -= entry.size;
    }
    parts.clear();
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
        if (size > partBytes || size > maxBytes) {
          report();
          return false;
        }
        if (now() - checked >= 60000 || bytes + size > maxBytes || available < size) {
          if (!prune(size)) {
            retryAt = now() + 60000;
            report();
            return false;
          }
        }
        let p = parts.get(base);
        if (!p) {
          const last = files()
            .filter((x) => x.name.startsWith(base))
            .sort((a, b) => a.name.localeCompare(b.name))
            .at(-1);
          p = last ? { index: Number(last.name.slice(-10, -6)), size: last.size } : { index: 0, size: 0 };
        }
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
        bytes += size;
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
        if (!prune()) {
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
