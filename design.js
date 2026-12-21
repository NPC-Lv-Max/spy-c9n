// Local design storyboard. All names, timers, roles and votes are illustrative.
const $=s=>document.querySelector(s);
const steps=['หน้าแรก','ห้องรอ','การ์ดลับ','สืบสวน','ลงคะแนน','แก้ตัว','เฉลย','สรุปคะแนน'];
const notes=['เลือกเมนูบนมือถือเพื่อดูตัวอย่างห้องรอ','ลองเลือกตัวละครบนมือถือ · QR เป็นตัวอย่าง','กดค้างที่การ์ดบนมือถือ หรือสลับดูทั้งสองบทบาท','แตะรูปเพื่อนบนมือถือเพื่อลองเปลี่ยนคู่สนทนา','ลองเลือกผู้ต้องสงสัยแล้วกดยืนยัน','สลับมุมมองเป็นสายลับ · มีเวลา 15 วินาทีเพื่อทายสถานที่','แสดงตัวสายลับและสถานที่หลังจบรอบ','ตัวอย่างคะแนนสะสมเมื่อเล่นครบ 5 รอบ'];
const people=['พี่มาย','มิว','นัท','คิว','วิน','ฟ้า','ภู','อิง','ต้น','พี่ตอง','บอส'];
const colors=['#f5a480','#ffb7a4','#acceb5','#ffd658','#a7baf1','#c6a3f4','#69d7cf','#ff8763','#a6cfea','#ffa99b','#edc376'];
const faceData=[[124,103,194,212,490],[133,102,207,250,451],[109,76,151,190,540],[100,72,153,237,518],[104,76,165,205,512],[125,87,178,278,460],[180,83,161,267,433],[122,86,174,232,404],[90,85,149,185,405],[74,67,135,188,449],[177,87,163,393,450]];
const id=i=>String(i+1).padStart(2,'0');
const logo='<img class="word" src="assets/brand/logo.svg" alt="SPY.C9N">';
const art=i=>'assets/cast/'+id(i)+'.png';
const face=i=>{
 const [x,y,d,w,h]=faceData[i];
 return '<span aria-hidden="true" class="face" style="--bg:'+colors[i]+'"><img src="'+art(i)+'" style="width:'+w/d*100+'%;left:'+(50-x/d*100)+'%;top:'+(53-y/d*100)+'%"></span>'
};
const card=k=>'<img class="card" draggable="false" alt="'+({spy:'สายลับ',staff:'คนทั่วไป',sealed:'ลับเฉพาะ'})[k]+'" src="assets/cards/'+k+'.svg">';
const paths={
 lock:'M6 10V7a6 6 0 0 1 12 0v3 M4 10h16v12H4zM12 15v2',
 clock:'M21 13a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 4V1m-3 0h6m-3 7v5l3 2',
 users:'M15 21v-2a6 5 0 0 0-12 0v2M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M17 4a4 4 0 0 1 0 7 M18 15q4 1 4 6',
 spy:'M16 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M14 15l7 7',
 touch:'M9 15V5a2 2 0 0 1 4 0v6q2-3 4 0q4 0 3 5l-1 5H9L3 14q1-4 6 1 M5 7q0-6 6-6',
 arrow:'M3 12h17m-7-7 7 7-7 7',
 check:'M3 12l6 6L21 6',
 tv:'M2 4h20v14H2zM8 22h8m-4-4v4',
 star:'M12 1l3 7 8 1-6 6 1 7-6-4-6 4 1-7-6-6 8-1z',
 vote:'M3 14h18v7H3zM6 8l7-7 6 6-7 7z',
 plus:'M12 3v18M3 12h18'
};
const ico=k=>'<svg class="glyph" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>';
let stage=3, selected=3, player=1, secret='staff', guess=0;
const locations=['ห้องเซิร์ฟเวอร์','ห้องประชุมลูกค้า','ร้านกาแฟ','สนามบิน','ห้องสัมภาษณ์','งานเลี้ยงบริษัท'];
const clocks=['','','','04:32','00:23','00:15','',''];
const hud=tv=>'<div class="hud">'+logo+(clocks[stage]?'<span class="time">'+ico('clock')+clocks[stage]+'</span>':'')+'<div class="info">'+(tv?(stage===1?'ห้อง CP4829':'รอบ 5 / 5')+'<span>'+ico('users')+' 11/11</span>':stage===1?'CP4829':'รอบ 5/5')+'</div></div>';
const btn=(s,n,icon='',extra='')=>'<button class="action '+extra+'" data-go="'+n+'">'+(icon?ico(icon):'')+s+'</button>';
const tag=t=>'<div class="tag">'+t+'</div>';
function tiles(mode){
 return '<div class="tiles '+mode+'">'+people.map((name,i)=>{
 let active=mode==='pick'?player===i:selected===i;
 let block=mode!=='pick'&&i===player;
 return '<button data-person="'+i+'" '+(block?'disabled':'')+' aria-pressed="'+(active&&!block)+'">'+face(i)+'<span>'+(mode==='pick'?'#'+id(i):block?'คุณ':name)+'</span></button>'
 }).join('')+'</div>'
}
function row(i,mode){
 const done=mode==='vote'? ![1,4,8].includes(i):true;
 return '<div class="person '+(done?'ready':'')+'">'+face(i)+'<b>'+people[i]+'</b><i>'+(done?ico('check'):'…')+'</i></div>'
}
function tv(){
 let base=stage?hud(true):'';
 switch(stage){
 case 0:return '<div class="tvHero">'+logo+'<h1>ใครคือสายลับในทีมเรา?</h1></div><div class="heroTag">'+ico('tv')+' เปิดห้องบนมือถือเพื่อเริ่มเกม</div>';
 case 1:return base+'<div class="lobby"><div class="join"><h2>สแกนเข้าห้อง</h2><img src="assets/room-demo.svg" alt="QR ตัวอย่าง"><strong>CP4829</strong></div><div><h2>พร้อมครบทีมแล้ว!</h2><div class="crew">'+people.map((_,i)=>row(i)).join('')+'</div></div></div>';
 case 2:return base+'<div class="center">'+card('sealed')+'<h1>เปิดการ์ดของคุณบนมือถือ</h1><p>อย่าให้คนข้าง ๆ เห็นนะ!</p></div>';
 case 3:return base+'<div class="dialogue"><strong>'+people[player]+'</strong><i>ถาม '+ico('arrow')+'</i><strong>'+people[selected]+'</strong></div>';
 case 4:return base+'<div class="center"><h1>ใครคือสายลับ?</h1><p>ลงคะแนนแล้ว 8 จาก 11 คน</p><div class="crew votes">'+people.map((_,i)=>row(i,'vote')).join('')+'</div></div>';
 case 5:return base+'<div class="center"><img src="assets/brand/icon.svg" class="suspect" alt=""><h1>โอกาสสุดท้ายของสายลับ</h1><p>ทุกคนเงียบก่อน! รอสายลับทายสถานที่</p></div>';
 case 6:return base+'<div class="result"><img class="figure" src="'+art(9)+'"><div>'+tag(guess===1?'SYSTEM BREACHED':'MISSION COMPLETE')+'<h1>'+(guess===1?'สายลับทายถูก!':'จับสายลับได้แล้ว!')+'</h1><h2>พี่ตองคือสายลับ</h2><p>สถานที่ลับ · ห้องประชุมลูกค้า</p></div></div>';
 case 7:return base+'<div class="center podium">'+tag('TOP 3　/　TEAM 11')+'<h1>สุดยอดนักสืบ</h1><div class="winners">'+[1,0,2].map(i=>'<div style="--rank:'+i+'"><img src="'+art(rank[i])+'"><b>'+people[rank[i]]+' · '+pts[i]+'</b><strong>'+(i+1)+'</strong></div>').join('')+'</div></div>';
 }
}
const rank=[0,1,9,6,7,4,2,10,3,8,5],pts=[18,17,16,15,14,13,12,11,10,9,8];
function phone(){
 let head=stage?hud(false):'';
 switch(stage){
 case 0:return '<div class="titleArt"></div>'+logo+'<h1>ใครคือสายลับในทีมเรา?</h1><div class="menus">'+btn('สร้างห้อง',1,'plus')+btn('เข้าร่วมห้อง',1,'arrow','light')+btn('เปิดโหมดทีวี',1,'tv','minor')+'</div>';
 case 1:return head+'<h1>เลือกตัวละคร</h1><p>ตัวละครของคุณ · '+people[player]+'</p>'+tiles('pick')+btn('พร้อมเล่น',2,'check');
 case 2:return head+'<h1>การ์ดของคุณ</h1><div class="roleTabs">'+['staff','spy'].map((s,i)=>'<button data-role="'+s+'" aria-pressed="'+(s===secret)+'">'+(['คนทั่วไป','สายลับ'][i])+'</button>').join('')+'</div><button class="flip" id="hold"><span class="cover">'+card('sealed')+'</span><span class="inside">'+card(secret)+'</span></button><div class="secretText"><div class="cover">'+ico('touch')+' กดค้างเพื่อเปิดการ์ด</div><div class="inside">'+(secret==='staff'?'ห้องประชุมลูกค้า<small>บทบาท · ผู้นำเสนอโปรเจกต์</small>':'คุณคือสายลับ<small>ฟังให้ดี แล้วทายสถานที่ให้ถูก</small>')+'</div></div>'+btn('เข้าใจแล้ว',3,'check');
 case 3:return head+'<button class="peek" id="hold"><span class="cover">'+card('sealed')+'<b>'+ico('lock')+' การ์ดลับ<small>กดค้างเพื่อดูบทบาท</small></b>'+ico('touch')+'</span><span class="inside">'+card(secret)+'<b>'+(secret==='spy'?'คุณคือสายลับ<small>ทายสถานที่ให้ถูก</small>':'ห้องประชุมลูกค้า<small>บทบาท · ผู้นำเสนอโปรเจกต์</small>')+'</b></span></button><h1>คุณจะถามใคร?</h1>'+tiles('talk')+btn('ถาม'+people[selected],4,'spy');
 case 4:return head+'<h1>ใครคือสายลับ?</h1><p>เลือกคนที่คุณสงสัยที่สุด</p>'+tiles('vote')+btn('โหวต'+people[selected],5,'vote');
 case 5:return head+card('spy')+'<h1>ที่นี่คือที่ไหน?</h1><div class="locations">'+locations.map((s,i)=>'<button data-guess="'+i+'" aria-pressed="'+(guess===i)+'">'+s+'</button>').join('')+'</div>'+btn('ยืนยันคำตอบ',6,'check');
 case 6:return head+'<div class="caught">'+face(9)+tag('SPY #10')+'</div><h1>พี่ตองคือสายลับ!</h1><p>'+(guess===1?'สายลับชนะ':'คนทั่วไปชนะ')+'</p><div class="ticket"><small>สถานที่ลับ</small><b>ห้องประชุมลูกค้า</b><small>สายลับทายว่า</small><b>'+locations[guess]+'</b></div>'+btn('ดูคะแนน',7,'star');
 case 7:return head+'<h1>คะแนนรวม</h1><div class="scores">'+rank.map((i,n)=>'<div><span>'+id(n)+'</span>'+face(i)+people[i]+'<b>'+pts[n]+'</b></div>').join('')+'</div>'+btn('กลับห้องรอ',1,'arrow');
 }
}
function render(){
 const a=$('#tv .view'),b=$('#phone .view');
 a.className=b.className='view step'+stage;
 a.innerHTML=tv();b.innerHTML=phone();
 $('nav').innerHTML=steps.map((s,i)=>'<button data-go="'+i+'" aria-current="'+(i===stage)+'">'+s+'</button>').join('');
 $('#note').textContent=notes[stage];
 const nav=$('nav'),cur=$('[aria-current=true]');
 nav.scrollLeft=cur.offsetLeft-(nav.clientWidth-cur.clientWidth)/2;
 const hold=$('#hold');
 if(hold){
  hold.onpointerdown=e=>{hold.setPointerCapture(e.pointerId);b.classList.add('open')};
  hold.onpointerup=hold.onpointercancel=hold.onlostpointercapture=hold.onblur=()=>b.classList.remove('open');
  hold.onkeydown=e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();b.classList.add('open')}};
  hold.onkeyup=()=>b.classList.remove('open');
  hold.oncontextmenu=e=>e.preventDefault()
 }
}
function change(n){
 stage=(n+steps.length)%steps.length;
 if(stage===4)selected=9===player?3:9;
 if(stage===3)selected=3===player?1:3;
 render()
}
document.addEventListener('click',e=>{
 const t=e.target.closest('button');if(!t)return;
 const d=t.dataset;
 if(t.id==='prev')change(stage-1);
 else if(t.id==='next')change(stage+1);
 else if(d.go!=null)change(+d.go);
 else if(d.role){secret=d.role;render()}
 else if(d.person!=null){if(stage===1)player=+d.person;else selected=+d.person;render()}
 else if(d.guess!=null){guess=+d.guess;render()}
});
window.onblur=()=>$('#phone .view').classList.remove('open');
window.onkeydown=e=>{if(e.key==='ArrowRight')change(stage+1);if(e.key==='ArrowLeft')change(stage-1)};
change(/^[0-7]$/.test(location.hash.slice(1))?Number(location.hash.slice(1)):3);
