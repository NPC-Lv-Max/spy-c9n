'use strict'

// Exercise the actual wire protocol, without accessing the server's rooms or clock.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { io } = require('socket.io-client')
const { createServer } = require('./server.cjs')

async function send(client, event, data = {}, allowed = true) {
  const label = event === 'act' ? data.type : event
  const ack = await client.socket.timeout(4000).emitWithAck(event, data)
  assert.equal(ack.ok, allowed, label + ': ' + (ack.error || 'unexpected success'))
  if (allowed === false) assert.ok(ack.error)
  return ack
}

const act = (c, type, fields) => send(c, 'act', {type, ...fields})
const forbid = (c, type, fields) => send(c, 'act', {type, ...fields}, false)

function until(client, predicate, label) {
  if (client.state && predicate(client.state)) return Promise.resolve(client.state)
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      client.socket.off('state', check)
      reject(new Error('Missing ' + label + ', latest phase ' + client.state?.phase))
    }, 5000)
    function check(state) {
      if (!predicate(state)) return
      client.socket.off('state', check)
      clearTimeout(timer)
      resolve(state)
    }
    client.socket.on('state', check)
  })
}

async function setup(t, count, dataDir = 'off') {
  const options = {dataDir, hostGrace:500, publicUrl:'http://room.test'}
  let server, url
  async function restart() {
    if (server) await server.close()
    server = createServer(options)
    const { port } = await server.listen(0, '127.0.0.1')
    url = 'http://127.0.0.1:' + port
  }
  await restart()
  const clients = []
  t.after(async () => {
    for (const c of clients) c.socket.disconnect()
    await server.close()
  })
  function connect() {
    const socket = io(url, {forceNew:true, transports:['websocket'], reconnection:false})
    const c = {socket, states:[]}
    socket.on('state', state => {
      c.state = state
      c.states.push(state)
    })
    clients.push(c)
    return c
  }
  const host = connect()
  const { code, id, token } = await send(host, 'create', {name:'พี่มาย', avatar:1})
  Object.assign(host, {id, token})
  assert.match(code, /^CP[0-9A-Z]{4}$/)
  const tv = connect()
  await send(tv, 'tv', {code})
  const players = [host]
  async function join(avatar) {
    const c = connect()
    const joined = await send(c, 'join', {code, avatar, name:'เพื่อน ' + avatar})
    Object.assign(c, {id:joined.id, token:joined.token})
    players.push(c)
    return c
  }
  for (let i = 2; i <= count; ++i) await join(i)

  async function phase(expected) {
    await Promise.all([tv,...players].map(c => until(c, s => s.phase === expected, expected)))
    return tv.state
  }
  async function start(spies, settings = {}) {
    await act(host, 'settings', {settings:{
      spies, minutes:3, rounds:3, category:'mixed', custom:[],
      hints:true, reactions:true, ...settings
    }})
    for (const c of players) await act(c, 'ready', {ready:true})
    await act(host, 'start')
    await phase('cards')
  }
  async function talk() {
    for (const c of players) await act(c, 'confirm')
    await phase('talk')
    const spies = players.filter(c => c.state.secret.spy)
    const staff = players.filter(c => !c.state.secret.spy)
    const { location } = staff[0].state.secret
    assert.equal(spies.length, tv.state.settings.spies)
    for (const c of players) assert.equal(c.state.me, c.id)
    for (const c of spies) {
      assert.ok(!c.state.secret.location && !c.state.secret.role)
      assert.equal(c.state.secret.ally ?? null, spies.find(p => p !== c)?.id ?? null)
    }
    assert.ok(tv.state.locations.includes(location))
    assert.equal(new Set(staff.map(c => c.state.secret.role)).size, staff.length)
    for (const c of staff) assert.equal(c.state.secret.location, location)
    return {spies, staff, location}
  }
  return {url, connect, code, host, tv, players, join, phase, start, talk, restart}
}

test('11 players and TV · access control, reconnect, majority, runoff, last guess, scores and awards', async t => {
  const {url, connect, code, host, tv, players, phase, start, talk} = await setup(t, 11)
  await until(tv, s => s.players.length === 11, 'full room')
  assert.equal(tv.state.me, null)
  assert.equal(tv.state.host, host.id)
  const outsider = connect()
  const info = await send(outsider, 'inspect', {code})
  assert.equal(info.taken.length, 11)
  await send(outsider, 'join', {code, name:'คนที่สิบสอง', avatar:1}, false)
  await send(outsider, 'resume', {code, token:host.id}, false)
  await forbid(tv, 'start')
  await forbid(players[1], 'settings', {settings:tv.state.settings})
  await forbid(host, 'start')
  const qr = await fetch(url + '/qr/' + code + '.svg')
  assert.equal(qr.status, 200)
  assert.match(await qr.text(), /<svg/)
  assert.equal((await fetch(url + '/game.cjs')).status, 404)
  await start(1)
  const rejoining = players[3]
  const privateCard = rejoining.state.secret
  rejoining.socket.disconnect()
  await until(tv, s => s.players.some(p => p.id === rejoining.id && !p.online), 'disconnect')
  const resumed = connect()
  const ack = await send(resumed, 'resume', {code, token:rejoining.token})
  assert.equal(ack.id, rejoining.id)
  players[3] = Object.assign(resumed, {id:ack.id, token:ack.token || rejoining.token})
  await phase('cards')
  assert.deepEqual(resumed.state.secret, privateCard)
  await forbid(tv, 'confirm')

  const {spies:[spy], staff, location} = await talk()
  await forbid(staff[0], 'guess', {location})
  await forbid(tv, 'advance')
  const asker = players.find(c => c.id === tv.state.asker)
  const recipient = players.find(c => c.id === tv.state.eligible[0])
  await forbid(recipient, 'ask', {target:asker.id})
  await act(asker, 'ask', {target:recipient.id})
  await until(tv, s => s.target === recipient.id, 'question')
  await act(recipient, 'answered')
  await until(tv, s => s.asker === recipient.id, 'answer')
  assert.ok(!tv.state.eligible.includes(asker.id))
  await act(asker, 'react', {target:recipient.id, emoji:'🍅'})
  await until(tv, s => s.reactions?.some(r => r.target === recipient.id && r.emoji === '🍅'), 'reaction')
  await forbid(asker, 'react', {target:recipient.id, emoji:'😂'})
  for (const c of players.slice(0, 5)) await act(c, 'early')
  await until(tv, s => s.early?.length === 5, 'minority proposal')
  assert.equal(tv.state.phase, 'talk')
  await act(players[5], 'early')
  await phase('vote')
  await forbid(tv, 'vote', {target:spy.id})
  await forbid(spy, 'vote', {target:spy.id})
  // One vote outside the tie. Neither tied candidate votes for themselves.
  const [rival, other, ...voters] = staff
  await act(rival, 'vote', {target:spy.id})
  await until(tv, s => s.voted?.includes(rival.id), 'vote status')
  assert.ok(!tv.state.myVote && !tv.state.ballots?.length)
  assert.ok(!spy.state.myVote)
  await forbid(rival, 'vote', {target:other.id})
  await act(spy, 'vote', {target:rival.id})
  await act(other, 'vote', {target:voters[0].id})
  for (const [i,c] of voters.entries()) await act(c, 'vote', {target:i<4 ? spy.id : rival.id})
  await phase('count')
  assert.equal(tv.state.ballots.length, 0)
  await until(tv, s => s.ballots?.length === 1, 'first public ballot')
  await act(host, 'advance')
  await phase('tie')
  assert.deepEqual(new Set(tv.state.candidates), new Set([spy.id, rival.id]))
  await act(host, 'advance')
  await phase('vote')
  await forbid(other, 'vote', {target:voters[0].id})
  for (const c of players) await act(c, 'vote', {target:c === spy ? rival.id : spy.id})
  await phase('count')
  await act(host, 'advance')
  await phase('last')
  assert.equal(tv.state.caught, spy.id)
  assert.ok(tv.state.deadline - tv.state.now <= 25000)
  await forbid(host, 'advance')
  await forbid(rival, 'guess', {location})
  await act(spy, 'guess', {location})
  await phase('reveal')
  assert.equal(tv.state.result.spyWin, true)
  assert.equal(tv.state.result.location, location)
  assert.equal(tv.state.result.gains[spy.id], 8)
  assert.equal(tv.state.unlocks, undefined)
  assert.ok(spy.state.unlocks.champ)
  assert.ok(!spy.state.unlocks.detective)
  assert.ok(staff.every(c => c.state.unlocks.detective && !c.state.unlocks.champ))
  assert.ok(tv.state.players.every(p => !p.proof && !p.unlocks))
  await forbid(rival === host ? other : rival, 'scores')
  await act(host, 'scores')
  await phase('scores')
  assert.equal(tv.state.finished, false)
  const firstScores = new Map(tv.state.players.map(p => [p.id, p.score]))

  await act(host, 'next')
  await phase('cards')
  assert.equal(tv.state.round, 2)
  const round2 = await talk()
  await act(host, 'advance')
  await phase('vote')
  const innocent = round2.staff[0]
  for (const c of players) await act(c, 'vote', {target:c === innocent ? round2.staff[1].id : innocent.id})
  await phase('count')
  await act(host, 'advance')
  await phase('reveal')
  assert.equal(tv.state.result.gains[round2.spies[0].id], 6)
  await act(host, 'scores')
  await phase('scores')
  for (const p of tv.state.players) assert.equal(p.score, firstScores.get(p.id) + tv.state.result.gains[p.id])
  await act(host, 'next')
  await phase('cards')
  const round3 = await talk()
  await act(round3.spies[0], 'guess', {location:tv.state.locations.find(l => l !== round3.location && !tv.state.used.some(x => x.name === l))})
  await phase('reveal')
  assert.equal(tv.state.result.spyWin, false)
  for (const c of round3.staff) assert.equal(tv.state.result.gains[c.id], 3)
  await act(host, 'scores')
  await phase('scores')
  assert.equal(tv.state.finished, true)
  assert.ok(tv.state.awards.length >= 5)
  await forbid(host, 'next')
  await act(host, 'reset')
  await phase('lobby')
  assert.ok(tv.state.players.every(p => p.score === 0))

  // Check every emitted snapshot, including transient frames between acknowledgements.
  for (const c of [tv,...players,rejoining]) {
    for (const s of c.states) {
      assert.ok(s.players.every(p => !p.token && !p.secret && p.spy == null && !p.role))
      assert.ok(!s.tokens && !s.token)
      if (c === tv) assert.ok(!s.secret && !s.myVote)
      if (!['reveal','scores'].includes(s.phase)) assert.ok(!s.result && !s.spies && !s.roles && !s.location)
    }
  }
})

test('two spies · private alliance, custom locations, disabled options and shared victory', async t => {
  const {host, tv, players, phase, start, talk} = await setup(t, 11)
  const custom = ['สวนลอยฟ้า','งานเลี้ยงรุ่น','ร้านซ่อมมือถือ']
  await start(2, {category:'custom', custom, hints:false, reactions:false})
  const {spies, location} = await talk()
  assert.deepEqual(new Set(tv.state.locations), new Set(custom))
  assert.ok(!players[0].state.hints?.length)
  await forbid(players[0], 'react', {target:players[1].id, emoji:'🍅'})
  await act(spies[1], 'guess', {location})
  await phase('reveal')
  assert.equal(tv.state.result.spyWin, true)
  assert.deepEqual(new Set(tv.state.result.spies), new Set(spies.map(c => c.id)))
  for (const c of spies) assert.ok(tv.state.result.gains[c.id] > 0)
  await act(host, 'reset')
  await phase('lobby')
})

test('lobby · duplicate avatar, removal, replacement and host handoff', async t => {
  const {code, connect, players, host, join, tv} = await setup(t, 4)
  const spare = connect()
  await send(spare, 'join', {code, name:'คนใหม่', avatar:3}, false)
  await forbid(players[1], 'kick', {target:players[2].id})
  await act(host, 'kick', {target:players[2].id})
  await until(tv, s => s.players.length === 3, 'kick')
  await send(spare, 'resume', {code, token:players[2].token}, false)
  await join(3)
  await send(host, 'leave')
  await until(tv, s => s.host !== host.id && s.players.length === 3, 'host transfer')
  assert.ok(tv.state.players.some(p => p.id === tv.state.host && p.online))
})

test('seats · lobby order follows players on every screen and locks at game start', async t => {
  const {players, tv, host, start, talk} = await setup(t, 4)
  const [first, second, third, fourth] = players
  async function checkOrder(order) {
    const ids = order.map(p => p.id)
    await Promise.all([tv, ...players].map(async c => {
      const state = await until(c, s => ids.every((id, i) => s.players[i]?.id === id), 'seat order')
      assert.deepEqual(state.players.map(p => p.id), ids)
      assert.deepEqual(state.players.map(p => p.avatar), order.map(p => players.indexOf(p) + 1))
      assert.equal(state.host, host.id)
      assert.equal(state.me, c === tv ? null : c.id)
    }))
  }
  await checkOrder(players)
  await act(fourth, 'seat', {target:second.id})
  await checkOrder([first, fourth, second, third])
  await act(host, 'seat', {target:third.id})
  const agreed = [fourth, second, third, first]
  await checkOrder(agreed)
  await forbid(second, 'seat', {target:'unknown-seat'})
  await forbid(tv, 'seat', {target:first.id})
  await start(1)
  await checkOrder(agreed)
  await forbid(host, 'seat', {target:fourth.id})
  await talk()
  await checkOrder(agreed)
})

test('server restart · resume original identity, cards and discussion deadline', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spy-c9n-test-'))
  try {
    await t.test('resume over a new socket', async session => {
      const {code, host, start, talk, restart, connect} = await setup(session, 4, dir)
      await start(1)
      await talk()
      const {secret, deadline} = host.state
      await restart()
      assert.ok(!fs.readFileSync(path.join(dir, 'rooms.json'), 'utf8').includes(host.token))
      const player = connect()
      await send(player, 'resume', {code, token:host.token})
      const state = await until(player, s => s.phase === 'talk', 'resumed discussion')
      assert.equal(state.me, host.id)
      assert.deepEqual(state.secret, secret)
      assert.equal(state.deadline, deadline)
      assert.equal(state.players.filter(p => p.online).length, 1)
    })
  } finally {
    fs.rmSync(dir, {recursive:true, force:true})
  }
})

test('Developer · badge only after a completed round, private and valid across restarts', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'spy-quest-'))
  const {code,host,players,tv,connect,start,talk,phase,restart}=await setup(t,4,dir)
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  const profile={name:'Developer',avatar:12}
  await send(connect(),'create',profile,false)
  await send(connect(),'join',{code,...profile},false)
  await forbid(host,'profile',profile)
  await start(1)
  await act(host,'reset')
  await phase('lobby')
  assert.equal(host.state.seabus,undefined)
  await start(1)
  const {spies,location}=await talk()
  await act(spies[0],'guess',{location})
  await phase('reveal')
  assert.ok(players.every(p=>p.state.seabus))
  assert.equal(new Set(players.map(p=>p.state.seabus)).size,4)
  assert.ok(!tv.state.seabus && tv.state.players.every(p=>!p.seabus))
  const seabus=host.state.seabus
  const champ=spies[0].state.unlocks.champ
  assert.ok(champ)
  assert.equal(tv.state.unlocks,undefined)
  assert.ok(players.every(p=>!p.state.unlocks.detective))
  await act(host,'reset')
  await phase('lobby')
  await forbid(host,'profile',{...profile,seabus:'x'.repeat(56)})
  await forbid(host,'profile',{...profile,seabus,accessory:'champ',proof:seabus})
  await forbid(host,'profile',{...profile,seabus,accessory:'detective',proof:champ})
  await forbid(host,'profile',{...profile,seabus,accessory:'unlisted'})
  await act(host,'profile',{...profile,seabus,accessory:'star'})
  await until(tv,s=>s.players[0].accessory==='star','star medal')
  await act(host,'profile',{...profile,seabus,accessory:'champ',proof:champ})
  await until(tv,s=>s.players[0].accessory==='champ','winner outfit')
  assert.ok(!JSON.stringify(tv.state).includes(champ))
  await forbid(players[1],'profile',{...profile,name:'ซ้ำ',seabus:players[1].state.seabus})
  await act(host,'profile',{name:'มาย',avatar:1})
  await send(connect(),'join',{code,...profile,seabus})
  await restart()
  await send(connect(),'create',{...profile,seabus,accessory:'champ',proof:champ})
})

test('TV owner · full capacity, private roles, join-only spectator, reconnect and handoff', async t => {
  const {connect}=await setup(t,1)
  const owner=connect(), spectator=connect()
  const {code, token}=await send(owner,'createTV')
  await until(owner,s=>s.tvHost,'TV ownership')
  assert.equal(owner.state.me,null)
  assert.equal(owner.state.players.length,0)
  await send(spectator,'tv',{code,token:'wrong'})
  await forbid(spectator,'settings',{settings:owner.state.settings})
  await forbid(owner,'start')
  await forbid(owner,'profile',{name:'ปลอม',avatar:1})
  await forbid(owner,'ready',{ready:true})
  const guest=connect()
  const {id}=await send(guest,'join',{code,name:'แขก',avatar:1})
  await act(owner,'kick',{target:id})
  await until(owner,s=>s.players.length===0,'empty room')
  const players=[]
  for(let avatar=1;avatar<=11;avatar++){
    const p=connect()
    Object.assign(p,await send(p,'join',{code,name:'คน'+avatar,avatar}))
    await act(p,'ready',{ready:true})
    players.push(p)
  }
  await send(connect(),'join',{code,name:'เกิน',avatar:1},false)
  await forbid(players[0],'start')
  await forbid(spectator,'start')
  await act(owner,'start')
  await until(owner,s=>s.phase==='cards','TV cards')
  await forbid(owner,'confirm')
  for(const c of players)await act(c,'confirm')
  await until(owner,s=>s.phase==='talk','TV talk')
  assert.equal(owner.state.players.length,11)
  await forbid(owner,'early')
  await forbid(owner,'guess',{location:owner.state.locations[0]})
  await forbid(owner,'vote',{target:players[0].id})
  const spy=players.find(c=>c.state.secret.spy)
  const place=players.find(c=>!c.state.secret.spy).state.secret.location
  await act(spy,'guess',{location:place})
  await until(owner,s=>s.phase==='reveal','TV reveal')
  await act(owner,'scores')
  await act(owner,'next')
  await act(owner,'reset')
  for(const state of [...owner.states,...spectator.states]){
    assert.equal(state.me,null)
    assert.ok(!state.secret&&!state.seabus&&!state.token)
  }
  assert.ok(!spectator.states.some(s=>s.tvHost))
  owner.socket.disconnect()
  const resumed=connect()
  await send(resumed,'tv',{code,token})
  await until(resumed,s=>s.tvHost,'TV reconnect')
  await act(resumed,'settings',{settings:resumed.state.settings})
  resumed.socket.disconnect()
  await until(spectator,s=>s.host===players[0].id,'TV host handoff')
  const stale=connect()
  await send(stale,'tv',{code,token})
  await forbid(stale,'start')
  await act(players[0],'settings',{settings:players[0].state.settings})
})

test('TV owner · empty room survives restart and QR opens a player link without owner credentials',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'spy-tv-'))
  const {url,connect,restart}=await setup(t,1,dir)
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  const controller=connect()
  const {code,token}=await send(controller,'createTV')
  const qr=await fetch(url+'/qr/'+code+'.svg')
  const expected=await require('qrcode').toString('http://room.test/?room='+code,{type:'svg',margin:4,errorCorrectionLevel:'M'})
  assert.equal(await qr.text(),expected)
  await restart()
  assert.ok(!fs.readFileSync(path.join(dir,'rooms.json'),'utf8').includes(token))
  const owner=connect()
  await send(owner,'tv',{code,token})
  await until(owner,s=>s.tvHost&&s.players.length===0,'restored TV')
  await send(owner,'leave')
  await send(connect(),'inspect',{code},false)
})

test('An offline voter can recover prizes after missing the reveal and restarting', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),'spy-rejoin-'))
  const {code,host,players,tv,connect,start,talk,restart}=await setup(t,4,dir)
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  await start(1)
  const {spies:[spy],staff,location}=await talk()
  const offline=staff.find(p=>p!==host)
  await act(host,'advance')
  for (const c of players) await act(c,'vote',{target:c===spy?staff[0].id:spy.id})
  offline.socket.disconnect()
  await until(tv,s=>s.players.some(p=>p.id===offline.id&&!p.online),'offline voter')
  await act(host,'advance')
  await act(spy,'guess',{location:tv.state.locations.find(l=>l!==location)})
  await act(host,'scores')
  await act(host,'next')
  await until(tv,s=>s.phase==='cards'&&s.round===2,'next round')
  assert.ok(tv.state.players.every(p=>!p.earned&&!p.unlocks))
  assert.equal(tv.state.recovered,undefined)
  await restart()
  const phone=connect()
  const {recovered}=await send(phone,'resume',{code,token:offline.token})
  assert.ok(recovered.seabus && recovered.unlocks.champ && recovered.unlocks.detective)
  assert.equal(phone.state.result,undefined)
  await send(connect(),'create',{name:'เกมใหม่',avatar:12,seabus:recovered.seabus,
    accessory:'detective',proof:recovered.unlocks.detective})
})
