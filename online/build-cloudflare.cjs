'use strict';
const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');
const { html, files, root } = require('./build.cjs');
const out = path.join(root, 'dist/cloudflare');
const publicDir = path.join(out, 'public');
const db = process.env.C9N_D1_ID || '00000000-0000-4000-8000-000000000000';
if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(db))
  throw Error('Expected C9N_D1_ID to be a D1 UUID');
fs.mkdirSync(publicDir, {recursive:true});
const save = (file, body) => fs.writeFileSync(path.join(publicDir,file),body);
save('index.html', html);
for (const [name, content] of Object.entries(files)) {
  if (name !== 'play.html')
    save(name, name === 'transport.js' ? 'window.spyPush = true;\n'+content : content);
}
fs.cpSync(path.join(root,'assets'),path.join(publicDir,'assets'),{
  recursive:true,
  filter:file=>fs.statSync(file).isDirectory() || /\.(svg|png|webp|woff2|mp3|ogg|jpg)$|-LICENSE.txt$/i.test(file)
});
save('_headers', '/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n  X-Robots-Tag: noindex, nofollow\n/assets/*\n  Cache-Control: public, max-age=86400\n');
esbuild.buildSync({
  entryPoints:[path.join(__dirname,'cloudflare.mjs')],outfile:path.join(out,'index.mjs'),
  bundle:true,format:'esm',platform:'browser',target:'es2022',minify:true,
  alias:{'node:crypto':path.join(__dirname,'random.cjs')},
  external:['cloudflare:workers'],define:{PUBLIC_FILES:'{}'},
});
const config = {
  name:'spy-c9n', main:'index.mjs', compatibility_date:'2025-11-01',
  workers_dev:true, preview_urls:false,
  assets:{directory:'./public',html_handling:'auto-trailing-slash'},
  d1_databases:[{binding:'DB',database_name:'spy-c9n',database_id:db,migrations_dir:'../../online/drizzle'}],
  durable_objects:{bindings:[{name:'UPDATES',class_name:'RoomUpdates'}]},
  migrations:[{tag:'v1',new_sqlite_classes:['RoomUpdates']}],
};
fs.writeFileSync(path.join(out,'wrangler.json'),JSON.stringify(config,null,2)+'\n');
console.log('Cloudflare build ready in dist/cloudflare');
