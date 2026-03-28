// Post-build: add _routes.json for Cloudflare Pages SPA routing
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(__dirname, '..', 'dist');
const routes = {
  version: 1,
  include: ['/*'],
  exclude: ['/assets/*']
};
fs.writeFileSync(path.join(dist, '_routes.json'), JSON.stringify(routes, null, 2));
console.log('Wrote _routes.json for Cloudflare Pages SPA routing');
