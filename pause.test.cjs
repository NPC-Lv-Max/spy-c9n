'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { io } = require('socket.io-client')
const { createServer } = require('./server.cjs')

test('paused room · TV owner, restart, secret ballots and mobile handoff', async t => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spy-pause-'))
  let server, url
  t.after(async () => {
    await server.close()
    fs.rmSync(dataDir, { recursive:true, force:true })
  })
  async function start() {
    server = createServer({dataDir})
    const { port } = await server.listen(0, '127.0.0.1')
    url = 'http://127.0.0.1:' + port
  }
  // The server sends each state before acknowledging the command on that socket.
  async function connect(event, payload = {}) {
    const socket = io(url, {forceNew:true, transports:['websocket'], reconnection:false})
    const client = {states:[]}
    socket.on('state', state => {
      client.state = state
      client.states.push(state)
    })
    client.send = async (event, data, allowed = true) => {
      const ack = await socket.timeout(4000).emitWithAck(event, data)
      assert.equal(ack.ok, allowed, (data.type || event) + ': ' + (ack.error || 'unexpected success'))
      return ack
    }
    client.act = (type, fields, allowed) => client.send('act', {type, ...fields}, allowed)
    return Object.assign(client, await client.send(event, payload))
  }

  await start()
  const tv = await connect('createTV')
  const {code,token} = tv
  const phones = []
  for (let avatar = 1; avatar <= 4; avatar++) {
    const phone = await connect('join', {code, avatar, name:'เพื่อน ' + avatar})
    phones.push(phone)
    await phone.act('ready', {ready:true})
  }
  await tv.act('start')
  await tv.act('pause')
  assert.ok(tv.state.paused)
  await phones[0].act('confirm', {}, false)
  await phones[0].act('resumeGame', {}, false)
  await tv.act('resumeGame')
  assert.equal(tv.state.paused, false)
  for (const p of phones) await p.act('confirm')
  const spy = phones.find(p => p.state.secret.spy)
  const crew = phones.filter(p => p !== spy)
  for (const p of crew) await p.act('early')
  await crew[0].act('vote', {target:spy.id})
  await tv.act('pause')
  const frozen = tv.state
  assert.equal(frozen.phase, 'vote')
  assert.deepEqual(frozen.voted, [crew[0].id])
  assert.ok(frozen.remainingMs > 0)
  await crew[1].act('vote', {target:spy.id}, false)
  await server.close()

  await start()
  const owner = await connect('tv', {code, token})
  const screen = await connect('tv', {code, token:'invalid'})
  assert.equal(owner.state.tvHost, true)
  assert.equal(owner.state.deadline, frozen.deadline)
  assert.equal(owner.state.roundId, frozen.roundId)
  assert.equal(owner.state.remainingMs, frozen.remainingMs)
  await screen.act('resumeGame', {}, false)

  const restored = []
  for (const p of phones) {
    const phone = await connect('resume', {code, token:p.token})
    assert.ok(phone.state.paused)
    assert.equal(phone.state.remainingMs, frozen.remainingMs)
    assert.deepEqual(phone.state.secret, p.state.secret)
    assert.equal(phone.state.myVote, p === crew[0] ? spy.id : null)
    assert.ok(phone.state.players.every(player => player.score === 0))
    restored.push(phone)
  }
  await owner.send('leave', {})
  const [host, other] = restored
  await other.act('resumeGame', {}, false)
  assert.equal(other.state.host, host.id)
  assert.equal(other.state.remainingMs, frozen.remainingMs)
  await host.act('resumeGame')
  assert.equal(host.state.paused, false)
  assert.equal(host.state.deadline - host.state.now, frozen.remainingMs)
  assert.deepEqual(host.state.voted, [crew[0].id])
  for (const p of restored) {
    if (p.id !== crew[0].id) await p.act('vote', {target:p.id === spy.id ? crew[0].id : spy.id})
  }
  await host.act('advance')
  assert.equal(host.state.phase, 'last')
  const location = crew[0].state.secret.location
  const wrong = host.state.locations.find(name => name !== location)
  await restored.find(p => p.id === spy.id).act('guess', {location:wrong})
  await host.act('scores')
  for (const player of host.state.players) assert.equal(player.score, player.id === spy.id ? 0 : 4)
  for (const display of [tv, owner, screen]) {
    for (const state of display.states) {
      assert.equal(state.me, null)
      assert.ok(!state.myVote && !state.secret && !state.token)
      if (state.paused) assert.ok(!state.result && !state.ballots)
    }
  }
})
