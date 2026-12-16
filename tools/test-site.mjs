import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

export async function testSite(emulate = false) {
  const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
    '.html': 'text/html', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png' };
  const server = createServer(async (req, res) => {
    try {
      const file = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html';
      if (!/^[\w./-]+$/.test(file) || file.includes('..') || !types[extname(file)]) throw Error();
      let data = await readFile(new URL('../' + file, import.meta.url));
      if (emulate && file === 'sender.mjs') {
        data = 'export async function prepareSender() {} export async function authorizeSender() {return "local-only";}';
      }
      if (emulate && file === 'firebase.mjs') {
        data = data.toString().replace('ucd-hackathon\'', 'demo-ucd-hackathon\'')
          .replace('const {getFunctions,', 'const {connectFunctionsEmulator, getFunctions,')
          .replace('const lookup = httpsCallable', "connectFunctionsEmulator(service, '127.0.0.1', 15001); const lookup = httpsCallable")
          .replace('initializeAuth,', 'connectAuthEmulator, initializeAuth,')
          .replace('getFirestore,', 'connectFirestoreEmulator, getFirestore,')
          .replace('const link =', `
            connectAuthEmulator(auth, 'http://127.0.0.1:19099', { disableWarnings: true });
            connectFirestoreEmulator(db, '127.0.0.1', 18080);
            const link =`);
        if (!data.includes("projectId: 'demo-ucd-hackathon'") || !data.includes('connectAuthEmulator(auth,')) throw Error();
      }
      res.writeHead(200, { 'Content-Type': types[extname(file)] });
      res.end(data);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch(process.platform === 'win32' ? { channel: 'chrome' } : {});
  return { server, browser, url: 'http://127.0.0.1:' + server.address().port + '/' };
}
