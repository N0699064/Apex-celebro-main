// Local API server for the support portal (stands in for the Netlify Function).
// Stores data as files in frontend/.support-data. Started by `npm run support:dev`;
// `npm start` proxies /api/support to it (see src/setupProxy.js).
//
// It needs SUPPORT_SESSION_SECRET; if you don't set one, a random one is made for this run
// (everyone is signed out when the server restarts).
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { createFileStore } from '../netlify/lib/support/store.mjs';
import { createHandler } from '../netlify/lib/support/router.mjs';

const port = Number(process.env.SUPPORT_API_PORT || 8888);
const env = { ...process.env };
if (!env.SUPPORT_SESSION_SECRET) env.SUPPORT_SESSION_SECRET = crypto.randomBytes(32).toString('hex');
const store = createFileStore(env.SUPPORT_STORE_DIR || path.resolve('.support-data'));
const handle = createHandler({ store, env });

http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const request = new Request(`http://${req.headers.host || `localhost:${port}`}${req.url}`, {
    method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body,
  });
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim().replace(/^::ffff:/, '');
  const response = await handle(request, { ip, geo: { country: { code: env.SUPPORT_DEV_COUNTRY || 'GB' } } });
  const headers = {};
  response.headers.forEach((v, k) => { headers[k] = v; });
  res.writeHead(response.status, headers);
  res.end(Buffer.from(await response.arrayBuffer()));
}).listen(port, () => console.log(`Support API listening on http://localhost:${port}/api/support`));
