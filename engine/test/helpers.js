// In-process HTTP harness: drives server.js `handle(req, res)` without opening a socket.
import { Readable } from 'node:stream';
import { handle } from '../server.js';

export function request(method, url, body = null, headers = {}) {
  return new Promise((resolve) => {
    const buf = body == null ? Buffer.alloc(0) : Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
    const req = Readable.from([buf]);
    req.method = method; req.url = url;
    req.headers = { 'content-type': typeof body === 'object' && !Buffer.isBuffer(body) && body != null ? 'application/json' : 'text/plain', ...headers };
    const res = { status: 0, headers: {}, chunks: [], writeHead(code, h) { this.status = code; this.headers = h; }, end(data) { if (data) this.chunks.push(data); const text = this.chunks.join(''); resolve({ status: this.status, headers: this.headers, text, json: text ? JSON.parse(text) : null }); } };
    handle(req, res);
  });
}
