'use strict';
(() => {
const $=sel=>document.querySelector(sel);
const root=$('#root'), popup=$('#popup'), secret=$('#secret');
const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const codeParams=new URLSearchParams(location.search);
const faces=[[124,103,194,212],[133,102,207,250],[109,76,151,190],[100,72,153,237],[104,76,165,205],[125,87,178,278],[180,83,161,267],[122,86,174,232],[90,85,149,185],[74,67,135,188],[177,87,163,393]];
const colors=['#f5a480','#ffb7a4','#acceb5','#ffd658','#a7baf1','#c6a3f4','#69d7cf','#ff8763','#a6cfea','#ffa99b','#edc376'];
const jobs=['QA','Design','Dev','Dev','CTO','Finance','QA ฝึกงาน','Dev','Dev ฝึกงาน','Senior','CEO'];
const icons={music:'M9 18V5l12-3v13M9 18a3.5 3 0 1 1-7 0a3.5 3 0 1 1 7 0M21 15a3.5 3 0 1 1-7 0a3.5 3 0 1 1 7 0M9 9l12-3',mute:'M3 3l18 18M3 9h3l5-4v3m0 5v6l-5-4H3V9m14-3q4 3 3 9',full:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',menu:'M3 5h18M3 12h18M3 19h18',close:'M5 5l14 14m0-14L5 19',gear:'M4 7h7m4 0h5M4 17h3m4 0h9M15 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M11 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',check:'M3 12l6 6L21 6',go:'M3 12h17m-7-7 7 7-7 7',clock:'M21 13a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 4V1m-3 0h6m-3 7v5l3 2',touch:'M9 15V5a2 2 0 0 1 4 0v6q2-3 4 0q4 0 3 5l-1 5H9L3 14q1-4 6 1 M5 7q0-6 6-6 5 0 6 5',users:'M15 21v-2a6 5 0 0 0-12 0v2M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M17 4a4 4 0 0 1 0 7 M18 15q4 1 4 6',pin:'M12 22S4 14 4 9a8 8 0 0 1 16 0c0 5-8 13-8 13M15 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0',hint:'M9 17h6c0-4 4-4 4-9a7 7 0 1 0-14 0c0 5 4 5 4 9M10 21h4',scan:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',heart:'M12 21L4 13C-3 6 6-1 12 6c6-7 15 0 8 7Z'};
const ico=k=>`<svg class="ic" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[k]}"/></svg>`;
const btn=(a,label,cls='',icon='',disabled=false)=>`<button type="button" class="btn ${cls}" data-do="${a}" ${disabled?'disabled':''}>${icon?ico(icon):''}${label}</button>`;
const tool=(a,k,title)=>`<button type="button" class="tool" data-do="${a}" title="${title}" aria-label="${title}">${ico(k)}</button>`;
const pad=n=>String(n).padStart(2,'0');
const art=n=>'assets/cast/'+pad(n)+'.png';
const card=k=>`<img alt="${({spy:'สายลับ',staff:'พนักงาน',sealed:'ลับเฉพาะ'})[k]}" class="role-card" src="assets/cards/${k}.svg" draggable="false">`;
function face(n){
 const [x,y,d,w]=faces[n-1];
 return `<span class="portrait" style="--bg:${colors[n-1]}"><img alt="" src="${art(n)}" style="width:${w/d*100}%;left:${50-x/d*100}%;top:${53-y/d*100}%"></span>`
}
const player=id=>s.players.find(p=>p.id===id);
const name=id=>esc(player(id)?.name);
const mine=()=>player(s.me);
const host=()=>s.me&&s.me===s.host;
const roomKey=code=>'spy-seat-'+code;
const read=(key,storage=localStorage)=>{try{return storage.getItem(key)}catch{return null}};
const write=(key,value,storage=localStorage)=>{try{value?storage.setItem(key,value):storage.removeItem(key)}catch{}};
let s=null,session=null,firstConnect=true,offset=0,toastTimer,selected=0,hint='',lastClock,holdId,latestReaction=0;
const socket=io();
const audio=new Audio('assets/music/night-shift.mp3');
audio.loop=true;audio.volume=.26;
let sound=read('spy-music')!=='off',ctx;
function unlock(){
 if(!sound||document.hidden)return;
 if(audio.paused)audio.play().catch(()=>{});
 if(window.AudioContext){ctx??=new AudioContext();if(ctx.state==='suspended')ctx.resume().catch(()=>{})}
}
function tone(notes,step=.085,length=.17,wave='sine'){
 if(!sound||!ctx||document.hidden)return;
 notes.forEach((n,i)=>{
 const osc=ctx.createOscillator(),g=ctx.createGain(),at=ctx.currentTime+i*step;
 osc.frequency.value=n;osc.type=wave;g.gain.setValueAtTime(.0001,at);
 g.gain.exponentialRampToValueAtTime(.074,at+.008);g.gain.exponentialRampToValueAtTime(.0001,at+length);
 osc.connect(g).connect(ctx.destination);osc.start(at);osc.stop(at+length+.05)
 })
}
function tools(){
 $('#tools').innerHTML=tool('music',sound?'music':'mute',sound?'ปิดเสียง':'เปิดเสียง')+(!s&&document.fullscreenEnabled?tool('full','full','เต็มจอ'):'')+(s?tool('options','menu','เมนูห้อง'):'')
}
function toast(str){
if(popup.open){const el=document.createElement('div');el.className='feedback';el.textContent=str;popup.append(el);setTimeout(()=>el.remove(),2400);return}
 $('#toast').textContent=str;clearTimeout(toastTimer);
 toastTimer=setTimeout(()=>$('#toast').textContent='',3300)
}
function hide(){popup.close();popup.innerHTML='';conceal()}
function modal(title,html){
 conceal();popup.innerHTML=`<div class="sheetHead"><h2>${title}</h2>${tool('close','close','ปิด')}</div>${html}`;
 if(!popup.open)popup.showModal();popup.scrollTop=0;
}
function confirmBox(title,caption,action,label='ยืนยัน'){
 modal(title,`<p>${caption}</p><div class="actions">${btn('close','ยกเลิก','light')+btn(action,label)}</div>`)
}
function home(){
 s=null;session=null;selected=0;hide();tools();
 document.body.className='';root.className='';root.removeAttribute('data-phase');window.renderHome(root,openHome)
}
function openHome(type){
 if(type==='rules')return rules();
 if(type==='create')return profile('create');
 const tv=type==='tv';
 modal(tv?'เปิดโหมดทีวี':'เข้าร่วมห้อง',`<form id="codeForm" data-mode="${type}"><p>${tv?'ใช้รหัสจากมือถือเจ้าของห้อง จอกลางไม่ใช้ที่นั่งผู้เล่น':'พิมพ์รหัสห้องจากเพื่อน เช่น CP4829'}</p>
 <label>รหัสห้อง<input autofocus name="code" required autocapitalize="characters" autocomplete="off" maxlength="6" placeholder="CP4829" /></label>
 <button class="btn">${tv?'เปิดจอกลาง':'เลือกตัวละคร'} ${ico('go')}</button></form>`)
}
function rules(){
 modal('วิธีเล่น',`<div class="rules"><div class="pair">${card('staff')+card('spy')}</div>
 <h3>01 · รวมทีม 4–11 คน</h3><p>ให้คนหนึ่งสร้างห้อง ที่เหลือสแกน QR หรือใส่รหัส เลือกตัวละครคนละตัวแล้วกดพร้อม เล่นบนมือถือได้เลย หรือเปิดโหมดทีวีด้วยรหัสเดียวกัน</p>
 <h3>02 · ดูการ์ดคนเดียว</h3><p>กดค้างเพื่อดู ปล่อยเพื่อซ่อน พนักงานได้สถานที่เดียวกันแต่บทบาทต่างกัน สายลับต้องตีเนียน ถ้ามีสองคนจะรู้ว่าใครคือคู่หู</p>
 <h3>03 · คุยกันต่อหน้า</h3><p>คนเริ่มเลือกเพื่อนแล้วถามออกเสียงโดยไม่พูดชื่อสถานที่ คนตอบกด “ตอบแล้ว” เพื่อถามต่อ ห้ามถามย้อนทันที และให้คนที่ยังไม่เคยตอบได้เล่นก่อน</p>
 <h3>04 · จับโป๊ะ</h3><p>หมดเวลาหรือกดจับโป๊ะเกินครึ่ง ให้โหวตภายใน 30 วินาที ใครได้คะแนนสูงสุดจะถูกจับ ถ้าเสมอให้แก้ต่างอีก 30 วินาทีแล้วโหวตใหม่เฉพาะคนที่เสมอ หากยังเสมอ สายลับรอด</p>
 <h3>05 · ใครชนะ?</h3><p>จับผิดคน สายลับชนะ จับถูกเพียงหนึ่งคน สายลับที่ถูกจับมีเวลา 15 วินาทีเพื่อทายสถานที่ ถ้าทายผิดหรือหมดเวลา พนักงานชนะ สายลับยังทายได้ก่อนโหวตด้วย คำตอบเดียวตัดสินทั้งทีมทันที</p>
 <h3>คะแนนต่อรอบ</h3><p>พนักงานชนะ +3 โหวตถูก +1 สายลับหนีรอด +6 หรือทายถูก +8</p></div>${btn('close','เข้าใจแล้ว','','check')}`)
}
function profile(mode,code='',taken=[]){
 const me=mode==='profile'?mine():null;
 const options=jobs.map((j,i)=>`<label class="pick"><input type="radio" name="avatar" value="${i+1}" ${me?.avatar===i+1?'checked':''} ${taken.includes(i+1)?'disabled':''} required>${face(i+1)}<span>${taken.includes(i+1)?'มีคนเลือก':j}</span></label>`).join('');
 modal(mode==='create'?'สร้างห้อง':me?'แก้ไขตัวละคร':'ห้อง '+esc(code),`<form id="profileForm" data-mode="${mode}" data-code="${esc(code)}"><label>ชื่อเล่น<input name="name" value="${esc(me?.name??read('spy-name'))}" required maxlength="20" placeholder="เพื่อน ๆ เรียกคุณว่าอะไร?" autocomplete="off"></label><p>เลือกตัวละครของคุณ</p><div class="picks">${options}</div>
 <button class="btn">${me?'บันทึก':mode==='create'?'สร้างห้อง':'เข้าร่วมห้อง'} ${ico('go')}</button></form>`)
}
function settings(){
 const config=s.settings;
 const list=(label,key,pairs)=>`<label>${label}<select name="${key}">${pairs.map(v=>{const [k,t]=Array.isArray(v)?v:[v,v];return `<option value="${k}" ${config[key]===k?'selected':''}>${t}</option>`}).join('')}</select></label>`;
 const check=(k,t)=>`<label class="binary">${t}<input type="checkbox" name="${k}" ${config[k]?'checked':''}></label>`;
 modal('ตั้งค่าห้อง',`<form id="settingsForm"><div class="twocol">${list('สายลับ','spies',[1,2])+list('เวลาสืบสวน (นาที)','minutes',[3,5,6,8,10])+list('จำนวนรอบ','rounds',[3,5,10,[0,'ไม่จำกัด']])+list('สถานที่','category',[['mixed','ผสม'],['office','CodePassion'],['general','ทั่วไป'],['custom','กำหนดเอง']])}</div>
 <label>เพิ่มสถานที่ บรรทัดละ 1 แห่ง<textarea name="custom" rows="3" placeholder="เช่น ร้านข้าวข้างตึก">${esc(config.custom.join('\n'))}</textarea></label>
 <small>เพิ่มได้ทุกหมวด สูงสุด 40 แห่ง ถ้าเลือกกำหนดเอง ให้ใส่อย่างน้อย 2 แห่ง</small>
 ${check('hints','คำถามแนะนำ')+check('reactions','ส่งรีแอ็กชัน')}<button class="btn">บันทึกการตั้งค่า</button></form>`)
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
 session={code:r.code,token:r.token};
 if(r.token)write(roomKey(r.code),r.token);
 history.replaceState({},'',mode==='tv'?'?tv='+r.code:'?room='+r.code);
 hide();return true
}
async function byCode(mode,raw){
 const code=raw.trim().toUpperCase().replace(/^(\d{4})$/,'CP$1');
 if(!/^CP\d{4}$/.test(code)){toast('ใส่รหัส CP และเลข 4 หลัก');return}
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
 const submit=f.querySelector('button');submit.disabled=true;
 try{
 if(f.id==='codeForm')await byCode(mode,d.code);
 if(f.id==='profileForm'){
 const payload={name:d.name.trim(),avatar:+d.avatar,code:f.dataset.code};
 if(!payload.name)return toast('ใส่ชื่อเล่นก่อนนะ');
 if(mode==='profile'?await act('profile',payload):await enter(mode,payload)){
 write('spy-name',payload.name);hide()
 }else if(mode==='join'){
 const info=await rpc('inspect',{code:payload.code});
 if(info)f.querySelectorAll('input[name=avatar]').forEach(el=>{if(info.taken.includes(+el.value)){el.checked=false;el.disabled=true;el.parentNode.querySelector('span').textContent='มีคนเลือก'}})
 }
 }
 if(f.id==='settingsForm'){
 const config={spies:+d.spies,minutes:+d.minutes,rounds:+d.rounds,category:d.category,custom:d.custom.split('\n').map(t=>t.trim()).filter(Boolean),hints:!!d.hints,reactions:!!d.reactions};
 if(await act('settings',{settings:config}))hide()
 }
 }finally{submit.disabled=false}
});
socket.on('connect',async()=>{
 $('#status').textContent='';
 if(session){
 const {code,token}=session;
 if(!await enter(token?'resume':'tv',{code,token})&&socket.connected)home();
 }else if(firstConnect){
 firstConnect=false;
 if(codeParams.get('tv'))await byCode('tv',codeParams.get('tv'));
 else if(codeParams.get('room'))await byCode('join',codeParams.get('room'));
 }
});
socket.on('removed',msg=>{history.replaceState({},'','/');home();toast(msg)});
socket.on('disconnect',()=>{conceal();$('#status').textContent='ขาดการเชื่อมต่อ · กำลังกลับเข้าห้อง…'});
socket.on('connect_error',()=>$('#status').textContent='กำลังเชื่อมต่อกับเซิร์ฟเวอร์…');

const emojis=['🤨','😂','🍅','💨','👀','❤️','🚨','🐛']
function conceal(){secret.hidden=true;secret.innerHTML=''}
document.addEventListener('pointerdown',e=>{
 unlock()
 if(!e.target.closest('#hold')||!s?.secret)return
 const z=s.secret
 secret.innerHTML=card(z.spy?'spy':'staff')+'<h2>'+(z.spy?(z.ally?'คู่หู · '+name(z.ally):'สืบหาสถานที่ให้ได้'):esc(z.location)+'</h2>'+esc(z.role))+'<p>ปล่อยเพื่อซ่อน</p>'
 secret.hidden=false
})
for(const k of ['pointerup','pointercancel','blur','contextmenu','visibilitychange'])window.addEventListener(k,conceal,true)
function clock(){
 if(!s?.deadline)return
 const n=Math.max(0,Math.ceil((s.deadline-Date.now()-offset)/1000))
 document.querySelectorAll('.time').forEach(x=>x.textContent=pad(Math.floor(n/60))+':'+pad(n%60))
 root.classList.toggle('urgent',n<=30&&s.phase==='talk')
 if(n!==lastClock&&n<=5)tone([600])
 lastClock=n
}
setInterval(clock,200)
function places(guess){
 modal((guess?'ทายได้ครั้งเดียว':'สถานที่ทั้งหมด')+' <span class="time"></span>',s.locations.map((x,i)=>btn(guess?'guess:'+i:'noop',esc(x),'light')).join(''))
 clock()
}
function scene(){
 const {phase:f,me,players:P,settings:c,result:r}=s
 const h=t=>'<h2>'+t+'</h2>'
 const team=P.map(p=>{
 const i=p.id,active=[s.asker,s.target].includes(i),votes=s.ballots?.filter(v=>v.target===i).length
 const mark=!p.online?'หลุด':f==='lobby'?(p.ready?'✓':'…'):f==='vote'?(s.voted.includes(i)?'✓':'…'):f==='count'?votes:''
 const rx=s.reactions?.filter(x=>x.target===i).map(x=>x.emoji).join('')||''
 return '<button class="unit '+(active?'active':'')+'" data-do="person:'+i+'">'+face(p.avatar)+'<b>'+esc(p.name)+'</b>'+mark+'<i>'+rx+'</i></button>'
 }).join('')
 const grid='<div class="grid">'+team+'</div>'
 const hold=me?'<button id="hold">'+card('sealed')+' กดค้างดูการ์ด</button>':''
 if(f==='lobby')return h('ห้อง '+s.code+' · '+P.length+'/11')+'<img class="qr" src="/qr/'+s.code+'.svg"><p>สายลับ '+c.spies+' คน · '+c.minutes+' นาที · '+(c.rounds||'∞')+' รอบ</p>'+grid+(me?btn('profile','เปลี่ยนตัวละคร','light')+btn('ready',mine().ready?'ยกเลิกพร้อม':'พร้อมเล่น'):'')+(host()?btn('settings','ตั้งค่า','light','gear')+btn('start','เริ่มเกม'):'')
 if(f==='cards')return h('เปิดการ์ดบนมือถือ')+(me?hold:card('sealed'))+h('พร้อม '+s.confirmed.length+'/'+P.length)+(me&&!s.confirmed.includes(me)?btn('confirm','เข้าใจแล้ว'):'')
 if(f==='talk')return hold+h(name(s.asker)+' ถาม '+(s.target?name(s.target):'ใครดี?'))+(me&&me===s.asker&&!s.target?'แตะเพื่อนเพื่อถาม':'')+grid+(me?((s.target&&(me===s.target||host()))?btn('answered','ตอบแล้ว'):'')+(host()&&!player(s.asker).online&&!s.target?btn('skip','ข้าม'):'')+btn('places','สถานที่','light')+(c.hints?btn('hint','ช่วยคิดคำถาม','light'):'')+btn('early',(s.early.includes(me)?'ยกเลิก':'จับโป๊ะ')+' '+s.early.length+'/'+(Math.floor(P.length/2)+1))+(c.reactions?'<p>แตะเพื่อนเพื่อส่งรีแอ็กชัน</p>':''):'')
 if(f==='vote'||f==='tie')return h(f==='tie'?'เสมอ! ให้แก้ต่าง':'โหวตจับสายลับ')+s.candidates.map(i=>name(i)).join(' · ')+grid+(s.myVote?'คุณเลือก '+name(s.myVote):'')
 if(f==='count')return h('เปิดคะแนน')+grid+s.ballots.map(v=>name(v.from)+' → '+name(v.target)).join(' · ')
 if(f==='last')return h(name(s.caught)+' มีโอกาสทายครั้งสุดท้าย')+(me===s.caught?btn('places','ทายสถานที่'):card('spy'))
 if(f==='reveal')return '<div class="countdown"></div><section>'+h(r.spyWin?'สายลับชนะ':'พนักงานชนะ')+esc(r.reason)+h(esc(r.location))+(r.guess?'ทายว่า '+esc(r.guess):'')+P.map(p=>'<p>'+esc(p.name)+' · '+esc(r.roles[p.id])+' +'+r.gains[p.id]+'</p>').join('')+(host()?btn('scores','ดูคะแนน'):'')+'</section>'
 return h('คะแนนรวม')+[...P].sort((a,b)=>b.score-a.score).map(p=>'<p>'+esc(p.name)+' · '+p.score+'</p>').join('')+s.awards.map(a=>'<b>'+esc(a.title)+' — '+a.winners.map(name).join(', ')+'</b><br>').join('')+(host()?(!s.finished?btn('next','รอบถัดไป'):'')+btn('reset','กลับห้องรอ'):'')
}
socket.on('state',v=>{
 const changed=s?.phase!==v.phase
 s=v;offset=v.now-Date.now()
 if(changed){hide();tone([330,494,660]);window.scrollTo(0,0)}
 tools();root.className='game '+(s.me?'':'tv')
 root.dataset.phase=s.phase
 root.innerHTML='<header><img src="assets/brand/logo.svg"> '+s.code+' · '+(s.round?'รอบ '+s.round:'รอผู้เล่น')+' <strong class="time"></strong></header><article>'+scene()+'</article>'
 clock()
})
document.addEventListener('click',async e=>{
 const key=e.target.closest('[data-do]')?.dataset.do
 if(!key)return
 const [a,id]=key.split(':')
 if(a==='close')return hide()
 if(a==='music'){sound=!sound;write('spy-music',sound?'on':'off');if(sound)unlock();else audio.pause();return tools()}
 if(a==='full')return document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
 if(a==='rules')return rules()
 if(a==='options')return modal(s.code,btn('rules','วิธีเล่น')+(document.fullscreenEnabled?btn('full','เต็มจอ'):'')+(host()&&s.round?btn('reset','จบเกม'):'')+btn('leave','ออกจากห้อง','light'))
 if(a==='leave'){if(await rpc('leave')){if(!s.round&&s.me)write(roomKey(s.code),null);history.replaceState({},'','/');home()}return}
 if(a==='profile')return profile(a,s.code,s.players.filter(p=>p.id!==s.me).map(p=>p.avatar))
 if(a==='settings')return settings()
 if(a==='ready')return act(a,{ready:!mine().ready})
 if(a==='hint')return modal('ลองถามดู',esc(s.hints[Math.floor(Math.random()*s.hints.length)])+btn('hint','สุ่มใหม่'))
 if(a==='places')return places(s.secret.spy)
 if(a==='guess')return confirmBox('ยืนยันคำตอบ?',esc(s.locations[id]),'send:'+id)
 if(a==='send')return act('guess',{location:s.locations[id]})
 if(a==='reset')return confirmBox('กลับห้องรอ?','คะแนนทั้งหมดจะถูกล้าง','clear')
 if(a==='clear')return act('reset')
 if(a==='person'&&s.me&&s.me!==id){
 if(s.phase==='lobby'&&host())return confirmBox('นำออกจากห้อง?',name(id),'kick:'+id)
 if(s.phase==='vote'&&!s.myVote&&s.candidates.includes(id))return confirmBox('ลงคะแนน?',name(id),'vote:'+id)
 if(s.phase==='talk'){
 selected=id
 return modal(name(id),(s.asker===s.me&&s.eligible.includes(id)?btn('ask:'+id,'ถามคนนี้'):'')+(s.settings.reactions?emojis.map((x,i)=>btn('react:'+i,x,'light')).join(''):''))
 }}
 if(['ask','vote','kick','react'].includes(a)){hide();return act(a,a==='react'?{target:selected,emoji:emojis[id]}:{target:id})}
 if(['start','confirm','answered','early','skip','next','scores'].includes(a))act(a)
})
home()
})();
