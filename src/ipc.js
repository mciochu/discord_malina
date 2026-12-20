import http from 'node:http';
import { chmodSync, rmSync } from 'node:fs';
import { Failure, readBody, requireThat } from './policy.js';

const socketPath = process.env.MALINA_SOCKET || 'data/malina.sock';
export function serveBot(dispatch, path = socketPath) {
  rmSync(path, { force: true });
  const server = http.createServer(async (req, res) => {
    try {
      requireThat(req.method === 'POST' && req.url === '/');
      const request=await readBody(req,16384);
      requireThat(request && !Object.hasOwn(request,'internal'));
      const value=await dispatch(request);
      res.end(JSON.stringify(value));
    } catch (e) {
      res.writeHead(e instanceof Failure ? e.status : 503);
      res.end('{}');
    }
  });
  server.requestTimeout = 12000;
  server.listen(path, () => chmodSync(path, 0o660));
  return server;
}
export function botCall(message, path = socketPath) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        socketPath: path,
        method: 'POST',
        path: '/',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(15000),
      },
      (res) => {
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('error', () => reject(new Failure(503)));
        res.on('end', () => {
          if (res.statusCode !== 200) return reject(new Failure(res.statusCode));
          try {
            resolve(JSON.parse(data));
          } catch {
            reject(new Failure(503));
          }
        });
      }
    );
    req.on('error', () => reject(new Failure(503)));
    req.end(JSON.stringify(message));
  });
}
