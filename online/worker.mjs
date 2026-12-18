import {handle} from './api.cjs';
import QRCode from 'qrcode/lib/core/qrcode.js';
import svg from 'qrcode/lib/renderer/svg-tag.js';

// Only the art, audio and fonts from our public, immutable release are fetched
// upstream. Never forward a browser's URL, cookies, room code or headers.
const source = 'https://raw.githubusercontent.com/NPC-Lv-Max/spy-c9n/61a86fe9b1b6eee6f6df03d0b2df291979f35e74';
const files = PUBLIC_FILES;
const types = {html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',
  svg:'image/svg+xml',png:'image/png',webp:'image/webp',woff2:'font/woff2',mp3:'audio/mpeg',ogg:'audio/ogg',jpg:'image/jpeg'};
function serve(body,mime,cache='no-store',status=200) {
  return new Response(body,{status,headers:{
    'Content-Type':mime,'Cache-Control':cache,'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff',
    'X-Robots-Tag':'noindex, nofollow',
  }});
}
const json = (data,status) => serve(JSON.stringify(data),'application/json',undefined,status);
const rejected = (status,error) => json({ok:false,error},status);
export async function api(request,db,url,notify) {
  const origin=request.headers.get('origin');
  if(request.method!=='POST'||(origin && origin!==url.origin) ||
     !/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||''))
    return rejected(403,'คำขอไม่ถูกต้อง');
  if(Number(request.headers.get('content-length'))>32768)return rejected(413,'ข้อมูลเยอะเกินไป');
  let input;
  try {
    const text=await request.text();
    if(text.length>32768)return rejected(413,'ข้อมูลเยอะเกินไป');
    input=JSON.parse(text);
  }catch{return rejected(400,'ข้อมูลไม่ถูกต้อง')}
  const ip=request.headers.get('CF-Connecting-IP')||'guest';
  try{
    return json(await handle(input,db,ip,notify));
  }catch(e){
    console.error('Room request failed',e.name,e.message?.startsWith('D1_ERROR')?'database':'server');
    return rejected(503,'ติดต่อห้องไม่ได้ กำลังลองใหม่');
  }
}
export default {
 async fetch(request,env){
   const url=new URL(request.url), path=url.pathname;
   if(path==='/api')return api(request,env.DB,url);
   if(!['GET','HEAD'].includes(request.method))return rejected(405,'Method not allowed');
   if(path==='/health')return json({ok:true,version:'0.6.2'});
   const file=path==='/'?'play.html':path.slice(1);
   const mime=types[file.split('.').pop()];
   if(Object.hasOwn(files,file))return serve(files[file],mime,'no-cache');
   const qr=/^\/qr\/([A-Z0-9]{6})\.svg$/.exec(path);
   if(qr){
     const value=url.origin+'/?room='+qr[1];
     return serve(svg.render(QRCode.create(value,{errorCorrectionLevel:'M'}),{margin:4}),types.svg);
   }
   if(mime && /^assets\/[a-zA-Z0-9_/-]+\.(svg|png|webp|woff2|mp3|ogg|jpg)$/.test(file)){
     const res=await fetch(source+path,{cf:{cacheTtl:86400,cacheEverything:true}});
     if(res.ok)return serve(res.body,mime,'public, max-age=86400');
   }
   return rejected(404,'Not found');
 }
};
