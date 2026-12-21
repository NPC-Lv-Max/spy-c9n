'use strict';
// Build the same UI with a Worker transport. No LAN data, test fixtures,
// server secrets, or per-player snapshots belong in the deployable bundle.
const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');
const root = path.resolve(__dirname, '..');
const out = path.join(root,'dist');
const read = file=>fs.readFileSync(path.join(root,file),'utf8');
const html = read('play.html').replace('__VERSION__',require('../package.json').version).replace('/socket.io/socket.io.js','transport.js');
const files = {'play.html':html,'transport.js':read('online/transport.js')};
for(const [,file] of html.matchAll(/(?:src|href)="([\w-]+\.(?:js|css))"/g))
  if(file!=='transport.js')files[file]=read(file);
fs.mkdirSync(path.join(out,'server'),{recursive:true});
fs.cpSync(path.join(__dirname,'drizzle'),path.join(out,'drizzle'),{recursive:true});
if(fs.existsSync(path.join(root,'.openai/hosting.json'))){
  fs.mkdirSync(path.join(out,'.openai'),{recursive:true});
  fs.copyFileSync(path.join(root,'.openai/hosting.json'),path.join(out,'.openai/hosting.json'));
}
// Sites uses a pinned asset mirror. Inline new font bytes in its CSS only.
const thaiFont='assets/fonts/bai-jamjuree-thai-700.woff2';
const sitesCss=files['play.css'].replace(thaiFont,
  'data:font/woff2;base64,'+fs.readFileSync(path.join(root,thaiFont)).toString('base64'));
esbuild.buildSync({
  entryPoints:[path.join(__dirname,'worker.mjs')],outfile:path.join(out,'server/index.js'),
  bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,
  alias:{'node:crypto':path.join(__dirname,'random.cjs')},
  // Bundle the updated card with the Sites worker. Cloudflare copies assets directly.
  define:{PUBLIC_FILES:JSON.stringify({...files, 'play.css':sitesCss, 'assets/cards/staff.svg':read('assets/cards/staff.svg')})},
});
console.log('Worker built with',Object.keys(files).length,'UI files');
module.exports = {html, files, root};
