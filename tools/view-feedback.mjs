// Run locally with the Firestore document ID. Never put an admin key in this site.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';

const id = process.argv[2];
if (!/^[a-zA-Z0-9]{20}$/.test(id || '')) {
  console.error('Usage: node tools/view-feedback.mjs <20-character feedback document ID>');
  process.exit(1);
}

async function readFeedback() {
  const project = 'ucd-hackathon';
  const require = createRequire(import.meta.url);
  const auth = require('firebase-tools/lib/auth');
  const account = auth.getProjectDefaultAccount(process.cwd());
  if (!account) throw Error('Run firebase login with your authorised account first.');
  const options = {project};
  auth.setActiveAccount(options, account);
  await require('firebase-tools/lib/requireAuth').requireAuth(options);
  const {Client} = require('firebase-tools/lib/apiv2');
  const api = new Client({urlPrefix:'https://firestore.googleapis.com', apiVersion:'v1'});
  const response = await api.get('/projects/' + project + '/databases/(default)/documents/feedback/' + id,
    {skipLog:{resBody:true}});
  return response.body.fields;
}

const escape = text => String(text ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const data = await readFeedback();
const images = (data.screenshots.arrayValue.values || []).map(({bytesValue}, i) => {
  const bytes = Buffer.from(bytesValue, 'base64');
  if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) return '<p>Unrecognised attachment omitted.</p>';
  return '<img alt="Screenshot ' + (i + 1) + '" src="data:image/jpeg;base64,' + bytes.toString('base64') + '">';
});
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Private hackathon feedback</title>
<style>body{margin:3rem auto;padding:0 1rem;max-width:70rem;font:1rem/1.6 system-ui;color:#092644;overflow-wrap:anywhere}
article{white-space:pre-wrap;background:#f2f6fa;padding:1.4rem;margin:1.5rem 0}img{max-width:100%;margin-bottom:1.5rem}</style>
<h1>Hackathon feedback</h1>
<p>${escape(data.name.stringValue)} &lt;${escape(data.email.stringValue)}&gt;<br>${escape(data.createdAt.timestampValue)}</p>
<article>${escape(data.message.stringValue)}</article>${images.join('')}</html>`;

// One local request, no screenshot files, no public server or persistent share link.
const path = '/' + randomUUID();
const server = createServer((req, res) => {
  if (req.method !== 'GET' || req.url !== path) return res.writeHead(404).end();
  res.writeHead(200, {
    'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-store',
    'Content-Security-Policy':"default-src 'none'; img-src data:; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
    'Referrer-Policy':'no-referrer', 'X-Content-Type-Options':'nosniff', Connection:'close'
  });
  res.end(html);
  server.close();
});
server.listen(0, '127.0.0.1', () => {
  console.log('Open once on this computer within two minutes: http://127.0.0.1:' + server.address().port + path);
  setTimeout(() => server.close(), 120000).unref();
});
