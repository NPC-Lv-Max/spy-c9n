'use strict';
const game = require('../game.cjs');
const profile = require('../profile.cjs');
const {maintain, act, remove} = require('./room.cjs');
const {TV_HOST} = game;
const TTL = 3 * 60 * 60 * 1000;
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const bytes = n => crypto.getRandomValues(new Uint8Array(n));
const base64 = data => btoa(String.fromCharCode(...new Uint8Array(data))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const opaque = n => base64(bytes(n));
const utf = value => new TextEncoder().encode(value);
const hash = async value => base64(await crypto.subtle.digest('SHA-256',utf(value)));
const fail = (error,removed=false) => ({ok:false,error,removed});
const keyCache = new WeakMap();

async function config(db) {
  if (keyCache.has(db)) return keyCache.get(db);
  const select = () => db.prepare("SELECT value FROM game_config WHERE name='reward'").first();
  let row = await select();
  if (!row) {
    await db.prepare("INSERT OR IGNORE INTO game_config(name,value) VALUES ('reward',?)").bind(opaque(32)).run();
    row = await select();
  }
  const key = await crypto.subtle.importKey('raw',utf(row.value),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const value = {key, questKey:(await hash(row.value)).slice(0,16)};
  keyCache.set(db,value);
  return value;
}
async function sign(db,id,kind='developer') {
  const {key}=await config(db);
  return id+'.'+base64(await crypto.subtle.sign('HMAC',key,utf(kind+':'+id)));
}
async function proofs(db,id,kinds) {
  const unlocks={};
  for(const kind of kinds) unlocks[kind]=await sign(db,id,kind);
  return {seabus:await sign(db,id),unlocks};
}
async function validatedProfile(db,msg) {
  const valid=async (proof,kind)=>typeof proof==='string' && /^[A-Za-z0-9_-]{12}\.[A-Za-z0-9_-]{43}$/.test(proof)
    && proof===await sign(db,proof.slice(0,12),kind);
  const unlocked=await valid(msg.seabus);
  const item=msg.accessory??'';
  if(!['','star','champ','detective'].includes(item) ||
     (item && !(item==='star'?unlocked:await valid(msg.proof,item)))) return null;
  return (room,data,except)=>({...profile(room,data,except,unlocked),accessory:item});
}
function prizes(id,{spies,spyWin,ballots}) {
  const spy=spies.includes(id), kinds=[];
  if(spy===spyWin)kinds.push('champ');
  if(!spy && ballots.some(b=>b.from===id && spies.includes(b.target)))kinds.push('detective');
  return kinds;
}
async function stateReply(db,s,id,full) {
  const {room,rev}=s;
  const reply={ok:true,code:room.code,rev,id};
  if(!full)return reply;
  const state=game.view(room,id,Date.now());
  if(state.me && state.result) Object.assign(state,await proofs(db,id,prizes(id,state.result)));
  reply.state=state;
  return reply;
}
async function limit(db,ip,group,now,max){
  const bucket=await hash(ip+':'+group+':'+Math.floor(now/60000));
  const row=await db.prepare('INSERT INTO entry_limits(bucket,hits,expires) VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits')
    .bind(bucket,now+120000).first();
  return row.hits <= max;
}
async function create(db,tv,data,check,now){
  const id=tv?TV_HOST:opaque(9),token=opaque(32);
  let players;
  try {players=tv?[]:[{...check({players:[]},data),id,online:true}]}catch(e){return fail(e.message)}
  for(let i=0;i<5;i++){
    const code=Array.from(bytes(6),n=>alphabet[n%32]).join('');
    const room={code,host:id,players};
    game.init(room);
    const s={room,seen:{[id]:now},hashes:{[id]:await hash(token)},rev:1};
    const item=await db.prepare('INSERT OR IGNORE INTO games(code,data,serial,expires) VALUES (?,?,1,?)')
      .bind(code,JSON.stringify(s),now+TTL).run();
    if(item.meta.changes) return {...await stateReply(db,s,id,true),token};
  }
  return fail('สร้างห้องไม่ได้ ลองอีกครั้ง');
}

// A request can land on any Worker. Only a matching serial may commit a
// snapshot. On conflict, re-check authorization and replay on fresh data.
async function handle(input,db,ip,notify) {
  const {type,data={}}=input||{};
  if(!data || typeof data!=='object'||Array.isArray(data))return fail('ข้อมูลไม่ถูกต้อง');
  const now=Date.now();
  if(type==='hello')return {ok:true,questKey:(await config(db)).questKey};
  const creating=type==='create'||type==='createTV';
  if(creating || ['join','inspect','tv','resume'].includes(type)){
    if(!await limit(db,ip,creating?'create':'enter',now,creating?16:160))
      return fail('ลองหลายครั้งเกินไป กรุณารอสักครู่');
  }
  const editing=type==='create'||type==='join'||(type==='act'&&data.type==='profile');
  const check=editing?await validatedProfile(db,data):null;
  if(editing&&!check)return fail('ทำภารกิจก่อนเลือกของแต่งตัว');
  if(creating){
    await db.batch([db.prepare('DELETE FROM games WHERE expires < ?').bind(now),
      db.prepare('DELETE FROM entry_limits WHERE expires < ?').bind(now)]);
    return create(db,type==='createTV',data,check,now);
  }
  if(!['inspect','join','tv','resume','poll','act','leave'].includes(type))return fail('คำสั่งไม่ถูกต้อง');
  const entering=['inspect','join','tv','resume'].includes(type);
  const code=entering?data.code:input.code;
  const token=entering?data.token:input.token;
  if(typeof code!=='string'||!/^[A-Z0-9]{6}$/.test(code))return fail('รหัสห้องไม่ถูกต้อง');
  const digest=typeof token==='string' && token.length===43?await hash(token):null;
  const gone=()=>fail('ไม่พบห้องหรือห้องปิดแล้ว',!entering);
  for(let retry=0;retry<12;retry++){
    const row=await db.prepare('SELECT data,serial FROM games WHERE code=? AND expires>?').bind(code,now).first();
    if(!row)return gone();
    const s=JSON.parse(row.data), {room}=s;
    const phase=room.phase;
    let changed=maintain(s,now),dirty=changed;
    let id=digest?Object.keys(s.hashes).find(k=>s.hashes[k]===digest):null;
    if(!entering && token && !id)return fail('สิทธิ์เข้าห้องหมดอายุ',true);
    if(type==='resume'&&(!id||id===TV_HOST))return fail('ไม่พบสิทธิ์กลับเข้าห้อง');
    if(type==='tv' && id!==TV_HOST)id=null;
    if(type==='inspect')return room.host?{ok:true,phase:room.phase,code,taken:room.players.map(p=>p.avatar)}:gone();
    if(type==='leave'&&!id)return {ok:true};
    if(type==='act'&&!id)return fail('จอกลางไม่มีสิทธิ์ควบคุมเกม');
    let issued;
    if(id && (now-(s.seen[id]||0)>=6000||type==='resume')){
      s.seen[id]=now;
      dirty=true;
      if(maintain(s,now))changed=true;
    }
    try{
      if(type==='join'){
        if(!room.host)return gone();
        if(room.phase!=='lobby')return fail('เกมเริ่มแล้ว รอเจ้าของห้องกลับห้องรอ');
        if(room.players.length>=11)return fail('ห้องเต็มแล้ว');
        id=opaque(9);
        room.players.push({...check(room,data),id,online:true});
        issued=opaque(32);
        s.hashes[id]=await hash(issued);
        s.seen[id]=now;
        changed=true;
      }else if(type==='act'){
        if(room.phase!==phase)return fail('หมดเวลาสำหรับขั้นตอนนี้แล้ว');
        act(s,id,data,now,check);
        changed=true;
      }else if(type==='leave'){
        remove(s,id,now);
        changed=true;
      }
    }catch(e){return fail(e instanceof TypeError?'ข้อมูลไม่ถูกต้อง':e.message)}
    if(changed){
      s.rev++;
      if(room.game?.result)for(const p of room.players)
        p.earned=[...new Set([...(p.earned||[]),...prizes(p.id,room.game.result)])];
    }
    if(changed||dirty){
      const write=room.host?
        db.prepare('UPDATE games SET data=?,serial=serial+1,expires=? WHERE code=? AND serial=?')
          .bind(JSON.stringify(s),now+TTL,code,row.serial):
        db.prepare('DELETE FROM games WHERE code=? AND serial=?').bind(code,row.serial);
      if(!(await write.run()).meta.changes)continue;
      if(changed)notify?.(code,s.rev);
    }
    if(type==='leave')return {ok:true};
    if(!room.host)return gone();
    const reply=await stateReply(db,s,id,type!=='poll'||input.rev!==s.rev);
    if(issued)reply.token=issued;
    if((type==='resume'||type==='tv')&&id)reply.token=token;
    if(type==='resume'){
      const p=room.players.find(p=>p.id===id);
      if(p?.earned)reply.recovered=await proofs(db,id,p.earned);
    }
    return reply;
  }
  return fail('ห้องกำลังอัปเดต ลองอีกครั้ง');
}
module.exports={handle};
