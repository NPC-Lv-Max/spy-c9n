'use strict';
(() => {
const $=sel=>document.querySelector(sel);
const root=$('#root'), popup=$('#popup'), secret=$('#secret');
const { escape:esc, label:gameLabel, searchKey, stacked }=window.gameLabels;
const codeParams=new URLSearchParams(location.search);
const colors=['#f5a480','#ffb7a4','#acceb5','#ffd658','#a7baf1','#c6a3f4','#69d7cf','#ff8763','#a6cfea','#ffa99b','#edc376','#83dbc9'];
const jobs=['QA','Design','Dev','Dev','CTO','Finance','QA ฝึกงาน','Dev','Dev ฝึกงาน','Senior','CEO','Developer'];
const icons={pause:'M6 4h4v16H6zM15 4h4v16h-4z',book:'M6 3h13a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6V3M3 7h5M3 12h5M3 17h5M11 8h5m-5 4h4',music:'M9 18V5l12-3v13M9 18a3.5 3 0 1 1-7 0a3.5 3 0 1 1 7 0M21 15a3.5 3 0 1 1-7 0a3.5 3 0 1 1 7 0M9 9l12-3',mute:'M3 3l18 18M3 9h3l5-4v3m0 5v6l-5-4H3V9m14-3q4 3 3 9',full:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',menu:'M3 5h18M3 12h18M3 19h18',close:'M5 5l14 14m0-14L5 19',gear:'M4 7h7m4 0h5M4 17h3m4 0h9M15 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M11 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',check:'M3 12l6 6L21 6',go:'M3 12h17m-7-7 7 7-7 7',clock:'M21 13a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 4V1m-3 0h6m-3 7v5l3 2',touch:'M9 15V5a2 2 0 0 1 4 0v6q2-3 4 0q4 0 3 5l-1 5H9L3 14q1-4 6 1 M5 7q0-6 6-6 5 0 6 5',users:'M15 21v-2a6 5 0 0 0-12 0v2M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M17 4a4 4 0 0 1 0 7 M18 15q4 1 4 6',pin:'M12 22S4 14 4 9a8 8 0 0 1 16 0c0 5-8 13-8 13M15 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0',hint:'M9 17h6c0-4 4-4 4-9a7 7 0 1 0-14 0c0 5 4 5 4 9M10 21h4',scan:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',heart:'M12 21L4 13C-3 6 6-1 12 6c6-7 15 0 8 7Z'};
const ico=k=>`<svg class="ic" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[k]}"/></svg>`;
const btn=(a,label,cls='',icon='',disabled=false)=>`<button type="button" class="btn ${cls}" data-do="${a}" ${disabled?'disabled':''}>${icon?ico(icon):''}${label}</button>`;
const tool=(a,k,title)=>`<button type="button" class="tool" data-do="${a}" title="${title}" aria-label="${title}">${ico(k)}</button>`;
const pad=n=>String(n).padStart(2,'0');
const card=k=>`<img alt="${({spy:'สายลับ',staff:'คนทั่วไป',sealed:'ลับเฉพาะ'})[k]}" class="role-card" src="assets/cards/${k}.svg" draggable="false">`;
function face(n){
 const {x,y,d,w,src}=window.spyCast(n);
 return `<span class="portrait" style="--bg:${colors[n-1]}"><img alt="" src="${src}" style="width:${w/d*100}%;left:${50-x/d*100}%;top:${53-y/d*100}%"></span>`
}
const player=id=>s.players.find(p=>p.id===id);
const name=id=>esc(player(id)?.name);
const mine=()=>player(s.me);
const host=()=>s.tvHost || (s.me && s.me===s.host);
const tvKey=code=>'spy-tv-'+code;
const roomKey=code=>'spy-seat-'+code;
const read=(key,storage=localStorage)=>{try{return storage.getItem(key)}catch{return null}};
const write=(key,value,storage=localStorage)=>{try{value?storage.setItem(key,value):storage.removeItem(key)}catch{}};
let s=null,session=null,firstConnect=true,offset=0,toastTimer,selected=null,lastClock,holdId=null;
const intermission=$('#intermission');
intermission.addEventListener('cancel',e=>e.preventDefault());
const wardrobe=window.createWardrobe({read,write});
const notebook=window.createNotebook({popup,modal,face,esc,ico,clock});
const socket=io();
const fx=window.fx;
let questKey='', badge='', unlockedRound='';
socket.on('questKey',key=>{
 questKey='spy-seabus-'+key;
 badge=read(questKey)||'';
 wardrobe.load(key,badge);
});
function trackReward(v){
 wardrobe.reward(v);
 if(!v.me||!v.result||!v.seabus)return;
 if(!badge){
  badge=v.seabus;
  write(questKey,badge);
  unlockedRound=v.me+'-'+v.round;
 }
}
async function copyRoom(button){
 const link=button.dataset.do==='link';
 const code=link?location.origin+'/?room='+encodeURIComponent(s.code):s.code, label=button.textContent;
 if(button.disabled)return;
 button.disabled=true;
 let copied=false;
 try{
  if(navigator.clipboard?.writeText){
   await navigator.clipboard.writeText(code);
   copied=true;
  }
 }catch{}
 // Phones on a local HTTP address often have no Clipboard API.
 if(!copied){
  const input=document.createElement('textarea');
  input.readOnly=true;
  input.value=code;
  input.style.cssText='position:fixed;left:0;top:0;opacity:0;font-size:16px';
  (popup.open?popup:document.body).append(input);
  try{
   input.focus({preventScroll:true});
   input.select();
   input.setSelectionRange(0,code.length);
   copied=document.execCommand('copy');
  }catch{}finally{input.remove()}
 }
 if(!copied)window.prompt(link?'คัดลอกลิงก์เข้าห้อง':'คัดลอกรหัสห้องนี้ได้เลย',code);
 button.textContent=copied?'✓ คัดลอกแล้ว':label;
 setTimeout(()=>{button.textContent=label;button.disabled=false},1500);
}
function tools(){
 const sound=fx.enabled;
 $('#tools').innerHTML=tool('music',sound?'music':'mute',sound?'ปิดเสียง':'เปิดเสียง')+(!s&&document.fullscreenEnabled?tool('full','full','เต็มจอ'):'')+(s?tool('options','menu','เมนูห้อง'):'')
}
function toast(str){fx.cue('error')
if(popup.open){const el=document.createElement('div');el.className='feedback';el.textContent=str;popup.append(el);setTimeout(()=>el.remove(),2400);return}
 $('#toast').textContent=str;clearTimeout(toastTimer);
 toastTimer=setTimeout(()=>$('#toast').textContent='',3300)
}
function hide(){popup.close();popup.innerHTML='';conceal()}
function modal(title,html,kind=""){
 popup.className=kind;
 conceal();popup.innerHTML=`<div class="sheetHead"><h2>${title}</h2>${tool('close','close','ปิด')}</div>${html}`;
 if(!popup.open)popup.showModal();popup.scrollTop=0;
}
function confirmBox(title,caption,action,label='ยืนยัน'){
 modal(title,`<p>${caption}</p><div class="actions">${btn('close','ยกเลิก','light')+btn(action,label)}</div>`)
}
function home(){window.clearExpressions();fx.state(null,s);intermission.close();
 if(s)notebook.sync(null);
 s=null;session=null;selected=0;hide();tools();
 document.body.className='';root.className='';root.removeAttribute('data-phase');window.renderHome(root,openHome)
}
function openHome(type){
 if(type==='rules')return rules();
 if(type==='create')return profile('create');
 const tv=type==='tv';
 modal(tv?'เปิดโหมดทีวี':'เข้าร่วมห้อง',`${tv?`
 <div class="tv-create"><h3>ให้ทีวีเป็นเจ้าของห้อง</h3>
 <p>เปิด QR ให้ทุกคนสแกน เล่นบนมือถือได้ครบ 11 คน คุมเกมจากคอมที่ต่อทีวี</p>
 ${btn('createTV','สร้างห้องบนทีวี','wide','go')}</div>
 <h3>หรือเปิดจอกลางสำหรับห้องที่มีอยู่</h3>`:''}<form id="codeForm" data-mode="${type}"><p>${tv?'ใส่รหัสเพื่อดูเกมเท่านั้น':'พิมพ์รหัสห้อง 6 ตัวจากเพื่อน'}</p>
 <label>รหัสห้อง<input autofocus name="code" required autocapitalize="characters" autocomplete="off" maxlength="6" placeholder="${window.spyOnline?'K9C7NP':'CP4829'}" /></label>
 <button class="btn">${tv?'เปิดจอกลาง':'เลือกตัวละคร'} ${ico('go')}</button></form>`)
}
function rules(){
 modal('วิธีเล่น',`<div class="rules"><div class="pair">${card('staff')+card('spy')}</div>
 <h3>01 · รวมทีม 4–11 คน</h3><p>ให้คนหนึ่งสร้างห้อง ที่เหลือสแกน QR หรือใส่รหัส เลือกตัวละครคนละตัวแล้วกดพร้อม เล่นบนมือถือได้เลย หรือเลือก “เปิดโหมดทีวี” แล้วกด “สร้างห้องบนทีวี” เพื่อให้ทุกคนสแกน QR จากจอใหญ่</p>
 <h3>02 · ดูการ์ดคนเดียว</h3><p>กดค้างเพื่อดู ปล่อยเพื่อซ่อน คนทั่วไปได้สถานที่เดียวกันแต่บทบาทต่างกัน สายลับต้องตีเนียน ถ้ามีสองคนจะรู้ว่าใครคือคู่หู</p>
 <h3>03 · ถามตอบด้วยเสียง</h3><p>ถ้าอยู่คนละที่ ให้เปิดสายกลุ่มในแอปที่ใช้คุยกันก่อน คนเริ่มเลือกเพื่อนแล้วถามออกเสียงโดยไม่พูดชื่อสถานที่ คนตอบกด “ตอบแล้ว” เพื่อถามต่อ ห้ามถามย้อนทันที และให้คนที่ยังไม่เคยตอบได้เล่นก่อน เปิด “สมุดนักสืบ” เพื่อดูว่าใครถามใครและจดคนที่สงสัยหรือไว้ใจไว้ส่วนตัว เปิดสมุดสถานที่เพื่อขีดฆ่าหรือติดดาว สายลับกด “ตอบสถานที่” ในสมุดแล้วเลือกและยืนยันคำตอบ</p>
 <h3>04 · จับโป๊ะ</h3><p>หมดเวลาหรือกดจับโป๊ะเกินครึ่ง ให้โหวตภายใน 30 วินาที ใครได้คะแนนสูงสุดจะถูกจับ ถ้าเสมอให้แก้ต่างอีก 30 วินาทีแล้วโหวตใหม่เฉพาะคนที่เสมอ หากยังเสมอ สายลับรอด</p>
 <h3>05 · ใครชนะ?</h3><p>จับผิดคน สายลับชนะ ถ้าจับสายลับได้ สายลับที่ถูกจับมีเวลา 25 วินาทีเพื่อทายสถานที่ ถ้าทายผิดหรือหมดเวลา คนทั่วไปชนะ สายลับยังทายได้ก่อนโหวตด้วย คำตอบเดียวตัดสินทั้งทีมทันที</p>
 <h3>พักเกม</h3><p>ระหว่างจับเวลา เจ้าของห้องกดเมนูมุมขวาบนแล้วเลือก “พักเกม” ได้ทั้งบนมือถือและทีวี เมื่อพร้อมให้กด “เล่นต่อ”</p>
 <h3>คะแนนต่อรอบ</h3><p>คนทั่วไปชนะ +3 โหวตถูก +1 สายลับหนีรอด +6 หรือทายถูก +8</p></div>${btn('close','เข้าใจแล้ว','','check')}`)
}
function profile(mode,code='',taken=[]){
 const me=mode==='profile'?mine():null;
 const options=jobs.map((j,i)=>{
  const id=i+1, locked=id===12&&!badge, busy=taken.includes(id);
  const label=locked?'???':id===12?j:busy?'มีคนเลือก':j;
  return `<label class="pick ${locked?'locked':''}"><input type="radio" name="avatar" value="${id}" ${me?.avatar===id?'checked':''} ${locked||busy?'disabled':''} required>${face(id)}<span class="pick-label">${label}</span>${id===12&&busy?'<small>มีคนเลือก</small>':''}</label>`;
 }).join('');
 const quest=`<div class="quest ${badge?'complete':''}">
  <b>${badge?'✓ ปลดล็อกแล้ว':'เควส · เล่นจบ 1 รอบ'} <span>${badge?'1':'0'}/1</span></b>
  <strong>${badge?'Developer':'???'}</strong> · ${badge?'นักพัฒนารับจ้าง สุขุมและใส่ใจทุกรายละเอียด':'ตัวละครลับ ชนะหรือแพ้ก็ปลดล็อกได้'}
 </div>`;
 modal(mode==='create'?'สร้างห้อง':me?'แก้ไขตัวละคร':'ห้อง '+esc(code),`<form id="profileForm" data-mode="${mode}" data-code="${esc(code)}"><label>ชื่อเล่น<input name="name" value="${esc(me?.name??read('spy-name'))}" required maxlength="20" placeholder="เพื่อน ๆ เรียกคุณว่าอะไร?" autocomplete="off"></label><p>เลือกตัวละครของคุณ</p><div class="picks">${options}</div>${quest}${wardrobe.options(me)}
 <button class="btn">${me?'บันทึก':mode==='create'?'สร้างห้อง':'เข้าร่วมห้อง'} ${ico('go')}</button></form>`)
 wardrobe.preview($('#profileForm'));
}
function settings(){
 const config=s.settings;
 const list=(label,key,pairs)=>`<label>${label}<select name="${key}">${pairs.map(v=>{const [k,t]=Array.isArray(v)?v:[v,v];return `<option value="${k}" ${config[key]===k?'selected':''}>${t}</option>`}).join('')}</select></label>`;
 const toggle=(key,title)=>`<label class="opt-switch">${title}<input type="checkbox" name="${key}" ${config[key]?'checked':''}></label>`;
 const heading=(icon,title)=>`<h3>${ico(icon)}${title}</h3>`;
 modal('ตั้งค่าห้อง',`<form id="settingsForm">
 <section>${heading('clock','รูปแบบเกม')}
 <div class="opt-pair">${list('เวลาสืบสวน','minutes',[3,5,6,8,10].map(n=>[n,n+' นาที']))+list('จำนวนรอบ','rounds',[[3,'3 รอบ'],[5,'5 รอบ'],[10,'10 รอบ'],[0,'ไม่จำกัด']])}</div>
 <fieldset><legend>จำนวนสายลับ</legend>${[1,2].map(n=>`<label><input type="radio" name="spies" value="${n}" ${config.spies===n?'checked':''}><span>${n} คน</span></label>`).join('')}</fieldset></section>
 <section>${heading('pin','สถานที่ลับ')}
 ${list('หมวดสถานที่','category',[['mixed','ผสมทุกหมวด'],['office','ออฟฟิศ Code Passion'],['general','ทั่วไป'],['custom','กำหนดเองเท่านั้น']])}
 <label class="opt-custom">เพิ่มสถานที่ <span id="placeCount" aria-live="polite"></span>
 <textarea name="custom" rows="2" aria-describedby="placeHelp" placeholder="ร้านกาแฟชั้นล่าง&#10;ห้องประชุมใหญ่">${esc(config.custom.join('\n'))}</textarea></label>
 <small id="placeHelp"></small></section>
 <section>${heading('hint','ระหว่างเล่น')}${toggle('hints','คำถามแนะนำ')+toggle('reactions','ส่งรีแอ็กชัน')}</section>
 <footer>${btn('close','ยกเลิก','quiet')}<button type="submit" class="btn">บันทึกการตั้งค่า</button></footer></form>`,'room-settings');
 const fields=$('#settingsForm').elements;
 const update=()=>{
  const count=new Set(fields.custom.value.split('\n').map(line=>line.trim().normalize().replace(/\s+/g,' ')).filter(Boolean)).size;
  const custom=fields.category.value==='custom';
  $('#placeCount').textContent=count+' / 40';
  $('#placeHelp').textContent=custom?'บรรทัดละ 1 แห่ง อย่างน้อย 2 แห่งที่ไม่ซ้ำกัน':'บรรทัดละ 1 แห่ง จะรวมกับหมวดที่เลือก';
  if(custom&&count&&(!+fields.rounds.value||count<=+fields.rounds.value))$('#placeHelp').textContent+=' · สถานที่น้อย อาจเดารอบสุดท้ายได้หรือวนชุดใหม่';
  fields.custom.setCustomValidity(count>40?'เพิ่มได้สูงสุด 40 แห่ง':custom&&count<2?'ใส่อย่างน้อย 2 แห่งที่ไม่ซ้ำกัน':'');
 };
 fields.custom.oninput=fields.category.onchange=fields.rounds.onchange=update;
 update();
}
async function rpc(type,data={}){
 if(!socket.connected){toast('กำลังเชื่อมต่อใหม่');return}
 let r;
 try{r=await socket.timeout(7500).emitWithAck(type,data)}
 catch{toast('ติดต่อห้องไม่ได้ ลองอีกครั้ง');return}
 if(!r.ok){toast(r.error);return}
 return r
}
const act=(type,payload={})=>rpc('act',{type,...payload});
async function enter(mode,data){
 const r=await rpc(mode,data);if(!r)return false;
 const tv=mode==='tv'||mode==='createTV';
 if(r.recovered){
  wardrobe.grant(r.recovered);
  if(!badge){badge=r.recovered.seabus;write(questKey,badge)}
 }
 session={code:r.code,token:r.token,tv};
 if(tv)write(tvKey(r.code),r.token,sessionStorage);
 else if(r.token)write(roomKey(r.code),r.token);
 history.replaceState({},'',tv?'?tv='+r.code:'?room='+r.code);
 hide();return true
}
async function byCode(mode,raw){
 let code=raw.trim().toUpperCase();
 if(!window.spyOnline)code=code.replace(/^(\d{4})$/,'CP$1');
 if(window.spyOnline&&!/^[A-Z0-9]{6}$/.test(code)){toast('ใส่รหัสห้อง 6 ตัว');return}
 if(!window.spyOnline&&!/^CP\d{4}$/.test(code)){toast('ใส่รหัส CP และเลข 4 หลัก');return}
 if(mode==='tv')return enter('tv',{code});
 const info=await rpc('inspect',{code});if(!info)return;
 const token=read(roomKey(code));
 if(token){
 if(await enter('resume',{code,token}))return;
 if(!socket.connected)return;
 }
 if(info.phase!=='lobby')return toast('เกมเริ่มแล้ว รอเจ้าของห้องกลับห้องรอ');
 if(info.taken.length>=11)return toast('ห้องเต็มแล้ว');
 profile('join',code,info.taken)
}
document.addEventListener('submit',async e=>{
 e.preventDefault();
 const f=e.target,mode=f.dataset.mode,d=Object.fromEntries(new FormData(f));
 const submit=f.querySelector('button:not([type=button])');submit.disabled=true;
 try{
 if(f.id==='codeForm')await byCode(mode,d.code);
 if(f.id==='profileForm'){
 const payload={name:d.name.trim(),avatar:+d.avatar,code:f.dataset.code};
 wardrobe.dress(payload,d.accessory);
 if(payload.avatar===12 || payload.accessory==='star')payload.seabus=badge;
 if(!payload.name)return toast('ใส่ชื่อเล่นก่อนนะ');
 if(mode==='profile'?await act('profile',payload):await enter(mode,payload)){
 write('spy-name',payload.name);wardrobe.save(payload.accessory);hide()
 }else if(mode==='join'){
 const info=await rpc('inspect',{code:payload.code});
 if(info)f.querySelectorAll('input[name=avatar]').forEach(el=>{if(info.taken.includes(+el.value)){el.checked=false;el.disabled=true;if(el.value!=='12')el.parentNode.querySelector('.pick-label').textContent='มีคนเลือก'}})
 }
 }
 if(f.id==='settingsForm'){
 const config={spies:+d.spies,minutes:+d.minutes,rounds:+d.rounds,category:d.category,custom:[...new Set(d.custom.split('\n').map(t=>t.trim().normalize().replace(/\s+/g,' ')).filter(Boolean))],hints:!!d.hints,reactions:!!d.reactions};
 if(await act('settings',{settings:config}))hide()
 }
 }finally{submit.disabled=false}
});
socket.on('connect',async()=>{
 $('#status').textContent='';
 if(intermission.open) updateBreak();
 if(session){
 const {code,token,tv}=session;
 if(!await enter(tv?'tv':'resume',{code,token})&&socket.connected)home();
 }else if(firstConnect){
 firstConnect=false;
 const code=codeParams.get('tv');
 if(code)await enter('tv',{code,token:read(tvKey(code),sessionStorage)});
 else if(codeParams.get('room'))await byCode('join',codeParams.get('room'));
 }
});
socket.on('removed',msg=>{history.replaceState({},'','/');home();toast(msg)});
socket.on('disconnect',()=>{conceal();if(intermission.open)updateBreak();$('#status').textContent='ขาดการเชื่อมต่อ · กำลังกลับเข้าห้อง…'});
socket.on('connect_error',()=>$('#status').textContent='กำลังเชื่อมต่อกับเซิร์ฟเวอร์…');


const emojis=['🤨','😂','🍅','💨','👀','❤️','🚨','🐛'];
const emojiLabels=['สงสัย','ขำมาก','ปามะเขือเทศ','โกหกแน่','จับตามอง','เชื่อใจ','มีพิรุธ','ส่งบั๊ก'];
const phaseLabel={lobby:'ห้องรอ',cards:'แจกการ์ด',talk:'สืบสวน',vote:'ลงคะแนน',count:'เปิดคะแนน',tie:'แก้ต่าง',last:'ทายสถานที่',reveal:'เฉลย',scores:'คะแนนรวม'};
const wrap=(t,k='')=>`<div class="game-panel ${k}">${t}</div>`;
const ribbon=(title)=>`<div class="ribbon">${title}</div>`;
const faceOf=id=>face(player(id).avatar);
function conceal(){
 holdId=null;
 secret.hidden=true;
 secret.replaceChildren();
}
function revealCard(id){
 if(!s?.secret||s.paused||holdId!==null)return;
 holdId=id;
 const z=s.secret;
 secret.innerHTML=`<section class="briefing ${z.spy?'agent':''}">
 <div class="flip">${card(z.spy?'spy':'staff')}</div>
 <div class="stub"><small>${z.spy?'สายลับ':'คนทั่วไป · สถานที่ลับ'}</small><h2>${z.spy?'ทายสถานที่ให้ถูก':gameLabel(z.location)}</h2>
 <p>${z.spy?(z.ally?'คู่หู · '+name(z.ally):'ฟังคำใบ้แล้วทำตัวให้เนียน'):'บทบาท · '+gameLabel(z.role)}</p></div>
 <p>ปล่อยเพื่อซ่อนทันที</p></section>`;
 secret.hidden=false;
 fx.cue('card');
}
document.addEventListener('pointerdown',e=>{
 fx.unlock();
 const b=e.target.closest('#hold');
 if(!b||e.button!==0||!e.isPrimary)return;
 b.setPointerCapture(e.pointerId);
 revealCard(e.pointerId);
});
document.addEventListener('contextmenu',e=>{if(e.target.closest('#hold'))e.preventDefault()});
for(const k of ['pointerup','pointercancel','lostpointercapture']){
 document.addEventListener(k,e=>{if(e.pointerId===holdId)conceal()},true);
}
window.addEventListener('keydown',e=>{
 fx.unlock();
 if(e.target.id==='hold'&&[' ','Enter'].includes(e.key)){
 e.preventDefault();if(!e.repeat)revealCard(e.key);
 }
});
window.addEventListener('keyup',e=>{if(holdId===e.key)conceal()});
for(const k of ['blur','pagehide','visibilitychange'])window.addEventListener(k,conceal,true);
function clock(){
 if(!s)return;
 const remaining=s.paused?s.remainingMs:s.deadline-Date.now()-offset;
 const n=s.deadline?Math.max(0,Math.ceil(remaining/1000)):null;
 if(n!==null){
  const time=pad(Math.floor(n/60))+':'+pad(n%60);
  document.querySelectorAll('.time').forEach(x=>{if(x.textContent!==time)x.textContent=time});
 }
 document.body.classList.toggle('clock-low',n!==null&&n<=10);
  const total=({talk:s.settings.minutes*60,cards:25,last:25,vote:30,tie:30})[s.phase];
  document.body.style.setProperty('--time-left',total?Math.min(100,n*100/total)+'%':'0%');
  root.classList.toggle('urgent',n!==null&&n<=30&&s.phase==='talk');
 if(!s.paused&&n!==lastClock&&n!==null)fx.tick(n,s);
 lastClock=n;
}
setInterval(clock,200);

function places(answer=false){
 const browse=s.phase==='lobby';
 const key='spy-place-notes',scope=[s.code,s.roundId,s.me].join('/');
 let marks={},mode='all';
 try{
  const saved=JSON.parse(sessionStorage.getItem(key));
  if(saved?.scope===scope)marks=saved.marks;
 }catch{}
 const used=new Map(s.used.map(x=>[x.name,x.round]));
 const rows=s.locations.map((name,i)=>({name,i,group:s.groups[i],round:used.get(name)}));
 modal((browse?'สถานที่ในห้อง':answer?'เลือกคำตอบ':'สมุดสถานที่')+' <span class="time"></span>',`
 <input id="filter" type="search" placeholder="ค้นหาจาก ${rows.length} สถานที่" aria-label="ค้นหาสถานที่">
 ${browse?'':`<div class="place-tabs"><button aria-pressed="true" value="all">ทั้งหมด</button><button value="left">ที่เหลือ</button><button value="star">★ สนใจ</button></div>
 <p id="left"></p>`}
 <div id="placeList"></div>
 ${!answer&&s.secret?.spy?btn('answer','ตอบสถานที่','wide','pin'):''}`,'places-dialog');
 const filter=$('#filter'),list=$('#placeList');
 function draw(){
  const left=r=>!r.round&&marks[r.i]!=='cut';
  if(!browse)$('#left').textContent='เหลือ '+rows.filter(left).length+' จาก '+rows.length+' · '+(answer?'แตะเพื่อเลือกคำตอบ': 'แตะชื่อเพื่อขีดฆ่าหรือคืนค่า');
  filter.classList.toggle('thai-stack',stacked.test(filter.value));
  const query=searchKey(filter.value);
  const visible=rows.filter(r=>searchKey(r.name).includes(query)&&
    (!answer||!r.round)&&(mode==='all'||(mode==='left'?left(r):marks[r.i]==='star')));
  list.innerHTML=[...new Set(visible.map(r=>r.group))].map(group=>
   '<h3>'+esc(group)+'</h3><div class="places">'+visible.filter(r=>r.group===group).map(({name,i,round})=>{
    const label=gameLabel(name),star=marks[i]==='star';
    if(browse||round)return round?'<span><s>'+label+'</s> · รอบ '+round+'</span>':'<span>'+label+'</span>';
    return '<div class="place-row '+(marks[i]==='cut'?'cut':'')+'">'+
     (answer?btn('guess:'+i,label,'light'):'<button data-note="'+i+'">'+label+'</button>')+
     '<button data-star="'+i+'" aria-label="สนใจ '+esc(name)+'" aria-pressed="'+star+'">'+(star?'★':'☆')+'</button></div>';
   }).join('')+'</div>').join('')||'<p>ไม่พบสถานที่ ลองเลือกทั้งหมด</p>';
 }
 filter.oninput=draw;
 if(!browse)popup.querySelector('.place-tabs').onclick=e=>{
  if(!e.target.value)return;
  mode=e.target.value;
  for(const b of e.currentTarget.children)b.setAttribute('aria-pressed',b.value===mode);
  draw();
 };
 list.onclick=e=>{
  const button=e.target.closest('button');
  if(!button)return;
  const {note,star}=button.dataset,i=note??star;
  if(i===undefined)return;
  const mark=note!==undefined?'cut':'star';
  marks[i]=marks[i]===mark?'':mark;
  try{sessionStorage.setItem(key,JSON.stringify({scope,marks}))}catch{}
  draw();
 };
 draw();clock();
}
function seats(){
 const seat=s.players.findIndex(p=>p.id===s.me);
 modal('เลือกที่นั่ง',`<p>คุณอยู่ที่นั่ง ${seat+1} เลือกตำแหน่งใหม่เพื่อเลื่อนลำดับบนจอทีวี</p>
 <div class="seat-list">${s.players.map((p,i)=>btn('move:'+p.id,pad(i+1)+face(p.avatar)+'<b>'+esc(p.name)+'</b>',i===seat?'':'light','',i===seat)).join('')}</div>`);
}
function updateBreak(){
 if(!s.paused){
  if(intermission.open)intermission.close();
  root.classList.remove('on-break');
  return;
 }
 if(!intermission.open){
  hide();
  window.clearExpressions();
  root.classList.add('on-break');
  document.querySelectorAll('.burst').forEach(el=>el.remove());
  intermission.showModal();
 }
 const resume=intermission.querySelector('button');
 resume.hidden=!host();
 resume.disabled=!socket.connected;
 intermission.querySelector('.break-stage').textContent='รอบ '+s.round+' · '+phaseLabel[s.phase];
 intermission.querySelector('.break-info').textContent=!socket.connected?'กำลังเชื่อมต่อกับห้องอีกครั้ง…':
  host()?'พร้อมแล้วกดเล่นต่อได้เลย':'รอเจ้าของห้องกดเล่นต่อ';
}
function options(){
 modal('ห้อง '+s.code,`<div class="stack">
 ${s.me?'<p>'+name(s.me)+(host()?' · เจ้าของห้อง':'')+'</p>':s.tvHost?'<p>ทีวี · เจ้าของห้อง</p>':'<p>ทีวี · จอกลาง</p>'}
 ${host()&&s.deadline?btn('pause','พักเกม','light','pause'):''}
 ${window.spyOnline?btn('link','คัดลอกลิงก์เข้าห้อง','light'):''}
 <button type="button" data-do="copy" class="btn mint" aria-live="polite">คัดลอกรหัสห้อง</button>
 ${btn('rules','วิธีเล่น','light')+(document.fullscreenEnabled?btn('full',document.fullscreenElement?'ออกจากเต็มจอ':'เต็มจอ','light','full'):'')}
 ${host()&&s.round?btn('reset','จบเกมและกลับห้องรอ'):''}
 ${btn('leave','ออกจากห้อง','quiet')}</div>`);
}
const reset=()=>confirmBox('กลับห้องรอ?','คะแนนทั้งหมดจะถูกล้าง','clear');
function choose(id){
 if((!s.me&&!(s.tvHost&&s.phase==='lobby'))||s.me===id||!player(id))return;
 if(s.phase==='lobby'&&host())return confirmBox('นำออกจากห้อง?',name(id),'kick:'+id);
 if(s.phase==='vote'&&!s.myVote&&s.candidates.includes(id)){
 return confirmBox('ยืนยันคะแนนของคุณ',`<span class="suspect">${faceOf(id)}${name(id)}</span>โหวตแล้วเปลี่ยนใจไม่ได้`,'vote:'+id,'โหวต');
 }
 if(s.phase!=='talk')return;
 selected=id;
 const ask=s.asker===s.me&&s.eligible.includes(id);
 const picker=emojis.map((x,i)=>btn('react:'+i,`<b>${x}</b>${emojiLabels[i]}`,'light')).join('');
 modal(name(id),(ask?btn('ask:'+id,'ถามคนนี้','wide','scan'):'')+
 (s.settings.reactions?`<h3>ส่งรีแอ็กชัน</h3><div class="stickers">${picker}</div><small>ส่งได้ทุก 5 วินาที</small>`:''),'person-dialog');
}
function deal(zone,changed){
 const done=s.confirmed.includes(s.me);
 if(changed){
  zone.innerHTML=wrap(`${ribbon('ภารกิจที่ '+pad(s.round))}
  <h1>${s.me?'การ์ดของคุณ':'เปิดการ์ดบนมือถือ'}</h1>
  ${s.me?`<div class="mission-strip"><b>${s.players.length} คน</b><b>สายลับ ${s.settings.spies} คน</b><b>${s.settings.minutes} นาที</b></div>`:''}
  <div class="deck">${s.me?'<button id="hold" aria-label="กดค้างดูการ์ด">'+card('sealed')+'</button>':card('sealed')}</div>
  <p>${s.me?ico('touch')+' กดค้างเพื่อดูบทบาท ปล่อยเพื่อซ่อน':'เก็บบทบาทไว้เป็นความลับ'}</p>
  ${s.me?'<div class="mission-tip">จำบทบาทของคุณไว้ แล้วถามเพื่อนโดยไม่พูดชื่อสถานที่</div>':''}
  <div id="confirmed"><div class="badges">${s.players.map(p=>`<span class="badge">${face(p.avatar)+ico('check')}</span>`).join('')}</div>
  <p></p>${s.me?btn('confirm','เข้าใจแล้ว','wide','check'):''}</div>`,'dealing');
  if(!s.me){
   // Warm the TV sprites before the first turn.
   for(const pose of (s.settings.reactions?['ask','answer','laugh','angry','shock','sweat']:['ask','answer'])){
    const img=new Image();img.fetchPriority='low';img.src='assets/poses/'+pose+'.png';
   }
  }
 }
 const confirmed=$('#confirmed');
 confirmed.querySelectorAll('.badge').forEach((el,i)=>el.classList.toggle('done',s.confirmed.includes(s.players[i].id)));
 confirmed.querySelector('p').textContent='พร้อมแล้ว '+s.confirmed.length+' / '+s.players.length+' คน';
 if(s.me&&done){
  const button=confirmed.querySelector('button');
  if(!button.disabled){button.disabled=true;button.lastChild.textContent='รอเพื่อนเปิดการ์ด'}
 }
}

// Preserve the original buttons and keyboard focus through player and vote updates.
function tile(id,label){
 return `<button class="tile" data-do="person:${id}">${faceOf(id)}<span>${label}</span><i hidden></i></button>`;
}
function updateTile(button,status,disabled,marker){
 const cls='tile '+status;
 if(button.className!==cls)button.className=cls;
 if(button.disabled!==!!disabled)button.disabled=!!disabled;
 const mark=button.lastElementChild;
 if(mark.dataset.value!==marker){
  mark.hidden=!marker;
  mark.dataset.value=marker;
  if(marker==='check')mark.innerHTML=ico('check');
  else mark.textContent=marker;
 }
}
function talk(zone,prev){
 if(!s.me){
  window.arena(zone,s);
  const stage=zone.querySelector('.ar-stage');
  const control=stage.querySelector('.tv-turn');
  if(!s.tvHost)control?.remove();
  else{
   const key=s.target?'answered':!player(s.asker)?.online?'skip':'';
   if(control?.dataset.do!==key){
    control?.remove();
    if(key)stage.insertAdjacentHTML('beforeend',btn(key,key==='answered'?'ตอบแล้ว · เปลี่ยนตา':'ข้ามคนที่ออฟไลน์','mint tv-turn'));
   }
  }
  return;
 }
 if(!zone.querySelector('#talkers')){
 zone.innerHTML=wrap(`<button id="hold" class="peek">${card('sealed')}<span>การ์ดลับ<small>กดค้างดูบทบาท</small></span>${ico('touch')}</button>
 <div id="turn"></div><div id="trail" class="mission-tip"></div><div id="talkers" class="tiles">${s.players.map(p=>tile(p.id,p.id===s.me?'คุณ':esc(p.name))).join('')}</div>
 <div class="commands"><div class="actions">${btn('book','สมุดนักสืบ','mint','book')}${btn('places','สมุดสถานที่','light','pin')}
 ${s.settings.hints?btn('hint','คำถาม','light','hint'):''}</div><div id="requests"></div></div>`,'talk-box');
 }
 const asking=s.me===s.asker&&!s.target;
 const prompt=s.target?(s.me===s.target?'ถึงตาคุณตอบแล้ว':name(s.asker)+' ถาม '+name(s.target)):asking?'คุณจะถามใคร?':name(s.asker)+' กำลังเลือกคนถาม';
 const reply=s.target&&(s.me===s.target||host());
 const skip=host()&&!player(s.asker).online&&!s.target;
 const help=asking?'เลือกคนที่มีกรอบสีทอง':s.settings.reactions?'แตะรูปเพื่อนเพื่อส่งรีแอ็กชัน':'ฟังให้ดีว่าใครมีพิรุธ';
 const turn=$('#turn');
 const turnHtml='<h1>'+prompt+'</h1>'+(reply?btn('answered',s.me===s.target?'ตอบแล้ว':'ให้คนตอบถามต่อ','mint','go'):skip?btn('skip','ข้ามคนที่ออฟไลน์'):`<p>${help}</p>`);
 if(turn.lastHtml!==turnHtml){turn.innerHTML=turnHtml;turn.lastHtml=turnHtml}
 const recent=s.turns.at(-1);
 $('#trail').innerHTML='ถามแล้ว '+s.turnCount+' ครั้ง · '+(recent?'ล่าสุด '+name(recent.from)+' → '+name(recent.target):'สายลับ '+s.settings.spies+' คน');
 const tiles=$('#talkers').children;
 s.players.forEach((p,i)=>{
  const active=p.id===s.asker?'asker':p.id===s.target?'answerer':'';
  const eligible=asking&&s.eligible.includes(p.id);
  updateTile(tiles[i],active+(eligible?' possible':''),p.id===s.me||(!eligible&&!s.settings.reactions),
   !p.online?'หลุด':active==='asker'?'ถาม':active==='answerer'?'ตอบ':'');
 });
 if(s.early.length!==prev?.early?.length||s.early.includes(s.me)!==prev?.early?.includes(s.me)){
 $('#requests').innerHTML=btn('early',(s.early.includes(s.me)?'ยกเลิกจับโป๊ะ':'จับโป๊ะ')+' · '+s.early.length+'/'+(Math.floor(s.players.length/2)+1),'wide','scan');
 }
 for(const r of s.reactions){
 if(prev?.reactions?.some(x=>x.from===r.from&&x.at===r.at))continue;
 const portrait=id=>$('#talkers [data-do="person:'+id+'"] .portrait');
 const frame=portrait(r.target),to=frame.getBoundingClientRect();
 window.showExpression(frame,player(r.target).avatar,r.emoji);
 const bubble=document.createElement('b');
 bubble.setAttribute('aria-hidden','true');
 bubble.className='burst';
 bubble.style.fontSize=(to.width*.58)+'px';
 bubble.style.top=to.height/2+'px';
 bubble.textContent=r.emoji;
 // Keep the face and the turn label visible, even while the list scrolls.
 const corner='translate(-55%,-62%) scale(.62)';
 bubble.style.transform=corner;
 frame.after(bubble);
 if(matchMedia('(prefers-reduced-motion: reduce)').matches){setTimeout(()=>bubble.remove(),1200);continue}
 const from=portrait(r.from).getBoundingClientRect();
 const anim=bubble.animate(r.emoji==='🍅'?[
 {transform:`translate(${from.x-to.x}px,${from.y-to.y}px) scale(.45)`},
 {transform:`translate(${(from.x-to.x)/2}px,${(from.y-to.y)/2-70}px) rotate(180deg)`,offset:.18},
 {transform:'rotate(360deg) scale(1.25)',offset:520/1500},
 {transform:corner+' rotate(360deg)',offset:.49},
 {opacity:1,transform:corner+' rotate(360deg)',offset:.8},{opacity:0,transform:corner+' rotate(360deg)'}
 ]:[{opacity:0,transform:'scale(.45)'},{opacity:1,transform:corner,offset:.16},{opacity:1,transform:corner,offset:.78},{opacity:0,transform:corner}],{duration:1500});
 anim.onfinish=()=>bubble.remove();
 }
}


function ballots(zone,prev){
 const {phase,players,candidates,me,myVote,voted,ballots=[]}=s;
 const count=phase==='count',tie=phase==='tie';
 const latest=ballots.at(-1);
 const ballotText=latest?`<div class="ballot">${faceOf(latest.from)}<span>${name(latest.from)}</span>${ico('go')}${faceOf(latest.target)}<span>${name(latest.target)}</span></div>`:'กำลังเปิดบัตรลงคะแนน…';
 if(!zone.querySelector('.ballots')){
  const heading=tie?'คะแนนเสมอ!':count?'เปิดคะแนนทีละใบ':candidates.length<players.length?'โหวตตัดสิน':'ใครคือสายลับ?';
  const list=candidates.map(id=>tile(id,name(id)+(id===me?' (คุณ)':''))).join('');
  zone.innerHTML=wrap(`<div>${ribbon(tie?'แก้ต่าง':count?'ผลโหวต':'ลงคะแนนลับ')}<h1>${heading}</h1></div>
  <div class="vote-copy"></div><div class="tiles">${list}</div>
  ${phase==='vote'?`<div class="progress">โหวตแล้ว <span></span> / ${players.length} คน<meter min="0" max="${players.length}"></meter></div>`:''}
  ${count?'<p></p>':me?btn('book','สมุดนักสืบ','quiet','book'):''}`,'ballots');
 }
 const copy=tie?'ให้คนที่เสมอกันแก้ต่าง ก่อนโหวตอีกครั้ง':count?ballotText:myVote?'คุณโหวตให้ '+name(myVote):me?'เลือกคนที่คุณสงสัยที่สุด':'เลือกคนที่สงสัยบนมือถือ';
 if(prev?.phase!==phase||prev.myVote!==myVote||(count&&prev.ballots?.length!==ballots.length)||!$('.vote-copy').hasChildNodes()){
  $('.vote-copy').innerHTML=copy;
 }
 const tiles=$('.ballots .tiles').children;
 candidates.forEach((id,i)=>{
  const tally=count?ballots.filter(b=>b.target===id).length:0;
  updateTile(tiles[i],myVote===id?'picked':latest?.target===id?'hit':'',
   !me||myVote||id===me||count||tie,tally?String(tally):voted?.includes(id)?'check':'');
 });
 if(count)$('.ballots>p').textContent='นับแล้ว '+ballots.length+' ใบ';
 if(voted){
  $('.progress span').textContent=voted.length;
  $('.progress meter').value=voted.length;
 }
}
function lastChance(zone){
 const caught=s.me===s.caught;
 zone.innerHTML=wrap(`${ribbon('โอกาสสุดท้าย')}<h1>${caught?'คุณถูกจับแล้ว!':name(s.caught)+' เป็นสายลับ!'}</h1>
 ${card('spy')}<p>${caught?'ทายสถานที่ให้ถูกก่อนหมดเวลาเพื่อชนะ':'กำลังรอสายลับทายสถานที่ ห้ามบอกใบ้!'}</p>
 ${caught?btn('places','ทายสถานที่','wide','pin'):''}`,'dealing');
}
function frame(){
 const f=s.phase;
 const round=s.round?'รอบ '+s.round+(s.settings.rounds?' / '+s.settings.rounds:''):'ห้อง '+s.code;
 root.className='game '+(s.me?'mobile':'tv');
 root.dataset.phase=f;
 root.innerHTML=`<header class="hud"><img src="assets/brand/logo.svg" alt="SPY.C9N">
 <div class="hud-center">${s.deadline?ico('clock')+'<strong class="time"></strong>':'<b>'+phaseLabel[f]+'</b>'}</div>
 <div class="hud-details">${round}${!s.me?`<span>${ico('users')} ${s.players.length}/11</span>`:''}</div></header>
 <div class="stage"></div>`;
 tools();
}
socket.on('state',v=>{
 const prev=s;
 s=v;offset=v.now-Date.now();
 if(v.phase==='lobby')unlockedRound='';
 trackReward(v);
 const changed=prev?.phase!==s.phase||prev.code!==s.code||prev.me!==s.me||prev.roundId!==s.roundId;
 if(changed){
 window.clearExpressions();hide();lastClock=null;frame();
 document.querySelectorAll('.burst').forEach(el=>el.remove());
 }else if(!s.me){
 if(prev.players.length!==s.players.length)$('.hud-details span').innerHTML=ico('users')+' '+s.players.length+'/11';
 }
 if(v.paused||intermission.open)updateBreak();
 notebook.sync(v);
 const zone=$('.stage');
 switch(s.phase){
 case 'lobby':window.lobby(zone,s);
 if(popup.open&&popup.classList.contains('places-dialog')&&JSON.stringify(prev?.locations)!==JSON.stringify(s.locations))places();
 break;
 case 'cards':deal(zone,changed);break;
 case 'talk':talk(zone,prev);break;
 case 'count':case 'vote':case 'tie':ballots(zone,prev);break;
 case 'last':if(changed){lastChance(zone);if(s.me===s.caught&&!s.paused)places(true)}break;
 case 'reveal':case 'scores':
 if(changed||prev.host!==s.host){
  window.ending(zone,s,a=>a==='reset'?reset():act(a));
  if(s.me)zone.querySelector('.fin-hero').insertAdjacentHTML('beforeend',btn('book','เปิดสมุดเทียบผลเฉลย','quiet','book'));
  if(s.me&&wardrobe.recent.length)zone.querySelector('.fin-hero').insertAdjacentHTML('beforeend',wardrobe.notice());
  if(s.me&&unlockedRound===s.me+'-'+s.round){
   const notice=document.createElement('div');
   notice.className='quest complete';
   notice.innerHTML=face(12)+'<div><b>เควสสำเร็จ · ปลดล็อก Developer แล้ว!</b>เลือกได้ที่ “ตัวละคร” เมื่อกลับห้องรอ</div>';
   zone.querySelector('.fin-hero').append(notice);
  }
 }
 break;
 }
 fx.state(v,prev);
 clock();
});
document.addEventListener('click',async e=>{
 fx.unlock();
 const key=e.target.closest('[data-do]')?.dataset.do;
 if(e.target.closest('button')&&key!=='music'&&!e.target.closest('#hold'))fx.cue('click');
 if(!key)return;
 const [a,id]=key.split(':');
 switch(a){
 case 'pause':case 'resumeGame':{
  const button=e.target.closest('button');
  button.disabled=true;
  try{await act(a)}finally{button.disabled=false}
  return;
 }
 case 'book':return notebook.open(id);
 case 'mark':return notebook.mark(id,key.split(':')[2],e.target.closest('button'));
 case 'link':case 'copy':return copyRoom(e.target.closest('button'));
 case 'close':return hide();
 case 'music':fx.toggle();return tools();
 case 'full':
 try{await (document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen());hide()}
 catch{toast('เบราว์เซอร์นี้เปิดเต็มจอไม่ได้')}
 return;
 case 'createTV':{
  const button=e.target.closest('button');
  button.disabled=true;
  try{await enter('createTV',{})}finally{button.disabled=false}
  return;
 }
 case 'rules':return rules();
 case 'options':return options();
 case 'leave':
 if(await rpc('leave')){
 if(s?.tvHost)write(tvKey(s.code),null,sessionStorage);
 if(s?.phase==='lobby'&&s.me)write(roomKey(s.code),null);
 history.replaceState({},'','/');home()
 }
 return;
 case 'profile':return profile(a,s.code,s.players.filter(p=>p.id!==s.me).map(p=>p.avatar));
 case 'settings':return settings();
 case 'seat':return seats();
 case 'move':hide();return act('seat',{target:id});
 case 'ready':return act(a,{ready:!mine().ready});
 case 'hint':return modal('ลองถามดู',`<blockquote>${esc(s.hints[Math.floor(Math.random()*s.hints.length)])}</blockquote>${btn('hint','สุ่มคำถามใหม่','wide','hint')}`);
 case 'catalog':return places();
 case 'ranking':return modal('คะแนนสะสม',[...s.players].sort((a,b)=>b.score-a.score).map(p=>'<p>'+esc(p.name)+' · '+p.score+' คะแนน</p>').join(''));
 case 'answer':return places(true);
 case 'places':return places(s.phase==='last');
 case 'guess':
  modal('ยืนยันคำตอบ? <span class="time"></span>',`
   <strong class="chosen-place">${gameLabel(s.locations[id])}</strong>
   <p>ตอบได้ครั้งเดียว ถ้าผิดทีมสายลับจะแพ้ทันที</p>
   <div class="actions">${btn('close','ยกเลิก','light')+btn('send:'+id,'ยืนยันคำตอบ')}</div>`,'guess-confirm');
  return clock();
 case 'send':return act('guess',{location:s.locations[id]});
 case 'reset':return reset();
 case 'clear':return act('reset');
 case 'person':return choose(id);
 case 'ask':case 'vote':case 'kick':case 'react':
 hide();return act(a,a==='react'?{target:selected,emoji:emojis[id]}:{target:id});
 case 'start':case 'confirm':case 'answered':case 'early':case 'skip':return act(a);
 }
});
home();
})();
