'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { init, action, view, tick, TV_HOST } = require('./game.cjs')

function roomWith(n = 4) {
  const players = Array.from({ length: n }, (_, i) =>
    ({ id: 'p'+i, name: 'คนที่'+(i+1), avatar: i+1, online: true }))
  const room = { code: 'CP4829', players, host: 'p0' }
  init(room)
  return room
}

function start(room, settings = {}) {
  act(room, room.host, 'settings', { settings: { ...room.settings, ...settings } })
  for (const p of room.players) act(room, p.id, 'ready', { ready: true })
  act(room, room.host, 'start')
}

function act(room, id, type, data = {}, time = 0) {
  action(room, id, { type, ...data }, time)
}

test('strict lobby inputs, readiness and distinct custom locations', () => {
  const tiny = roomWith(3)
  assert.throws(() => start(tiny))
  const room = roomWith()
  const defaults = structuredClone(room.settings)
  for (const changes of [
    { spies: 0 }, { spies: '2' }, { minutes: 4 }, { category: 'generalx' },
    { hints: 1 }, { custom: ['<x>'] }, { custom: Array(41).fill('บ้าน') },
    { custom: ['สวน  ', 'สวน'], category: 'custom' }
  ]) {
    assert.throws(() => act(room, room.host, 'settings', { settings: { ...defaults, ...changes } }))
    assert.deepEqual(room.settings, defaults)
  }
  room.players.slice(0, 3).forEach(p => act(room, p.id, 'ready', { ready: true }))
  assert.throws(() => act(room, room.host, 'start'))
  assert.throws(() => act(room, null, 'ready', { ready: true }))
  assert.throws(() => act(room, 'p1', 'settings', { settings: defaults }))
  start(room, { category: 'office', custom: ['สวน', 'สวน '] })
  assert.equal(view(room, null).locations.length, 21)
  assert.throws(() => act(room, room.host, 'settings', { settings: defaults }))
})

test('hidden roles and player-specific information survive a JSON server restart', () => {
  const room = roomWith(11)
  start(room, { spies: 2, category: 'general' })
  assert.equal(view(room, null).locations.length, 20)
  const snapshot = JSON.parse(JSON.stringify(room))
  for (const p of [...room.players, { id: null }, { id: 'not-in-room' }]) {
    assert.deepEqual(view(snapshot, p.id, 500), view(room, p.id, 500))
  }
  assert.equal(view(room, 'not-in-room').secret, undefined)
  assert.deepEqual(view(room, null).players.map(p => Object.keys(p)),
    room.players.map(() => ['id', 'name', 'avatar', 'online', 'ready', 'score']))
  assert.equal(view(room, null).secret, undefined)
  assert.throws(() => act(room, 'p1', 'reset'))
  act(room, room.host, 'reset')
  assert.equal(room.deadline, null)
  assert.equal(room.round, 0)
  assert.equal(room.game, null)
})

test('everyone answers before a repeat and the question cannot be bounced right back', () => {
  for (let count = 4; count <= 11; count++) {
    const room = roomWith(count)
    start(room)
    tick(room, 25_000)
    for (let cycle = 0; cycle < 3; cycle++) {
      const seen = new Set()
      for (let i = 0; i < count; i++) {
        const { asker, eligible } = view(room, null)
        assert.ok(!eligible.includes(asker))
        assert.ok(eligible.every(id => !seen.has(id)))
        const target = eligible[0]
        assert.ok(target)
        act(room, asker, 'ask', { target }, 25_001)
        assert.throws(() => act(room, asker, 'ask', { target }, 25_001))
        act(room, target, 'answered', {}, 25_002)
        assert.equal(view(room, null).asker, target)
        assert.throws(() => act(room, target, 'ask', { target: asker }, 25_002))
        seen.add(target)
      }
      assert.equal(seen.size, count)
    }
  }
})

test('public turn history records completed answers only and follows the round across a restart', () => {
  let room = roomWith()
  room.host = TV_HOST
  start(room)
  const { roundId } = view(room, TV_HOST)
  assert.ok(roundId)
  assert.equal(view(room, 'p1').turns, undefined)
  tick(room, room.deadline)
  const { asker: from, eligible: [target, other] } = view(room, null)
  act(room, from, 'ask', { target })
  assert.throws(() => act(room, other, 'answered'))
  assert.deepEqual(view(room, null).turns, [])
  act(room, TV_HOST, 'answered', { target: other, from: other })
  assert.throws(() => act(room, target, 'answered'))
  act(room, target, 'ask', { target: other })
  room = JSON.parse(JSON.stringify(room))

  // An unanswered question at timeout is not a completed turn.
  for (const phase of ['talk', 'vote', 'count', 'tie', 'vote', 'count', 'reveal', 'scores']) {
    assert.equal(room.phase, phase)
    for (const id of [null, TV_HOST, from, target]) {
      const state = view(room, id)
      assert.equal(state.roundId, roundId)
      assert.deepEqual(state.turns, [{ from, target }])
      assert.equal(state.turnCount, 1)
      assert.deepEqual(state.respondents, [target])
      if (!state.me) assert.equal(state.secret, undefined)
    }
    if (phase === 'reveal') act(room, TV_HOST, 'scores')
    else if (room.deadline != null) tick(room, room.deadline)
  }
  act(room, TV_HOST, 'next')
  assert.notEqual(view(room, TV_HOST).roundId, roundId)
  tick(room, room.deadline)
  assert.deepEqual(view(room, null).turns, [])
  assert.deepEqual(view(room, null).respondents, [])
  assert.equal(view(room, null).turnCount, 0)
  act(room, TV_HOST, 'reset')
  assert.equal(view(room, TV_HOST).roundId, undefined)
  start(room)
  assert.equal(room.round, 1)
  assert.notEqual(view(room, 'p1').roundId, roundId)
})

test('older saved rounds can record answers and only the latest 100 pairs are broadcast', () => {
  const room = roomWith()
  start(room)
  act(room, room.host, 'advance')
  for (const key of ['roundId', 'turns', 'turnCount', 'respondents']) delete room.game[key]
  const old = view(room, null)
  assert.equal(old.roundId, null)
  assert.deepEqual(old.turns, [])
  assert.equal(old.turnCount, 0)
  assert.deepEqual(old.respondents, [])
  const turns = []
  for (let i = 0; i < 105; i++) {
    const { asker: from, eligible: [target] } = view(room, null)
    act(room, from, 'ask', { target })
    act(room, target, 'answered')
    turns.push({ from, target })
  }
  const state = view(room, null)
  assert.equal(state.turnCount, 105)
  assert.equal(room.game.turns.length, 100)
  assert.deepEqual(state.turns, turns.slice(-100))
  assert.deepEqual(state.respondents, [...new Set(turns.map(turn => turn.target))])
})

test('disconnected player can be skipped, reactions expire and cooldown is enforced', () => {
  const room = roomWith()
  start(room)
  act(room, room.host, 'advance')
  assert.throws(() => act(room, room.host, 'skip'))
  const { asker } = view(room, null)
  room.players.find(p => p.id === asker).online = false
  const online = room.players.filter(p => p.online)
  room.host = online[0].id
  act(room, room.host, 'skip')
  assert.notEqual(view(room, null).asker, asker)
  assert.ok(!view(room, null).eligible.includes(asker))
  const reaction = { emoji: '🍅', target: online[1].id }
  act(room, room.host, 'react', reaction)
  assert.equal(view(room, null, 3999).reactions.length, 1)
  assert.equal(view(room, null, 4000).reactions.length, 0)
  assert.throws(() => act(room, room.host, 'react', reaction, 4999))
  act(room, room.host, 'react', reaction, 5000)
  assert.equal(room.stats[online[1].id].tomatoes, 2)
  act(room, room.host, 'early')
  act(room, room.host, 'early')
  assert.equal(view(room, null).early.length, 0)
})

test('absolute deadlines, secret ballot, gradual count and last-chance timeout', () => {
  const room = roomWith()
  start(room, { minutes: 3 })
  assert.equal(room.deadline, 25_000)
  assert.equal(tick(room, 24_999), false)
  assert.equal(tick(room, 26_100), true)
  assert.equal(room.deadline, 205_000)
  const spy = room.game.spies[0]
  const staff = room.players.filter(p => p.id !== spy)
  assert.throws(() => act(room, spy, 'guess', { location: room.game.location }, 205_000))
  assert.equal(room.phase, 'vote')
  assert.equal(room.deadline, 235_000)
  for (const p of staff) act(room, p.id, 'vote', { target: spy }, 220_000)
  assert.equal(view(room, spy).myVote, null)
  assert.equal(view(room, staff[1].id).myVote, spy)
  assert.equal(view(room, null).ballots, undefined)
  tick(room, 235_000)
  assert.deepEqual(view(room, null).ballots, [])
  assert.equal(tick(room, 235_849), false)
  assert.equal(tick(room, 235_850), true)
  assert.equal(view(room, null).ballots.length, 1)
  tick(room, 237_550)
  assert.equal(view(room, null).ballots.length, 3)
  tick(room, 239_550)
  assert.equal(room.phase, 'last')
  assert.throws(() => act(room, room.host, 'advance', {}, 239_551))
  assert.equal(room.deadline, 254_550)
  assert.equal(tick(room, 254_549), false)
  tick(room, 254_550)
  assert.equal(room.phase, 'reveal')
  assert.equal(view(room, null).result.spyWin, false)
  assert.equal(room.stats[spy].score, 0)
  for (const p of staff) assert.equal(room.stats[p.id].score, 4)
  tick(room, 400_000)
  for (const p of staff) assert.equal(room.stats[p.id].score, 4)
})

test('second tie including abstentions ends round and credits spy escape exactly once', () => {
  const room = roomWith()
  start(room)
  tick(room, 900_000)
  assert.equal(room.phase, 'reveal')
  const { result } = view(room, null)
  assert.equal(result.spyWin, true)
  assert.equal(result.caught, null)
  assert.equal(result.gains[result.spies[0]], 6)
  assert.equal(tick(room, 900_001), false)
})

test('only the caught spy can use the shared last chance', () => {
  const room = roomWith(11)
  start(room, { spies: 2 })
  act(room, room.host, 'advance')
  act(room, room.host, 'advance')
  const [caught, ally] = room.game.spies
  for (const p of room.players) act(room, p.id, 'vote', { target: p.id === caught ? ally : caught })
  act(room, room.host, 'advance')
  assert.equal(room.phase, 'last')
  assert.equal(view(room, null).caught, caught)
  const location = room.game.location
  assert.throws(() => act(room, ally, 'guess', { location }))
  assert.throws(() => act(room, caught, 'guess', { location: '' }))
  act(room, caught, 'guess', { location })
  assert.equal(room.phase, 'reveal')
  assert.equal(room.stats[caught].score, 8)
  assert.equal(room.stats[ally].score, 8)
  assert.throws(() => act(room, caught, 'guess', { location }))
})

test('endless matches avoid repeating the previous location, scoreboard can be reset', () => {
  const room = roomWith(11)
  start(room, { rounds: 0, category: 'custom', custom: ['เชียงใหม่', 'ขอนแก่น', 'ภูเก็ต'] })
  let previous
  for (let i = 1; i <= 12; i++) {
    assert.equal(room.round, i)
    const { spies, location } = room.game
    assert.notEqual(location, previous)
    previous = location
    act(room, room.host, 'advance')
    act(room, spies[0], 'guess', { location })
    act(room, room.host, 'scores')
    assert.equal(view(room, null).finished, false)
    assert.equal(view(room, null).players.reduce((sum, p) => sum + p.score, 0), 8 * i)
    act(room, room.host, 'next')
  }
  act(room, room.host, 'reset')
  assert.ok(view(room, null).players.every(p => p.score === 0 && !p.ready))
})

test('all 40 locations and custom games offer ten different plain roles',()=>{
  const {locations,customRoles}=require('./content.cjs')
  assert.equal(locations.length,40)
  assert.ok(locations.find(l=>l.name==='ห้องอบรม AI').roles.includes('วิทยากร'))
  for(const roles of [customRoles,...locations.map(l=>l.roles)]){
    assert.equal(roles.length,10)
    assert.equal(new Set(roles).size,10)
    assert.ok(roles.every(role=>role.trim() && !role.includes('เปิดไมค์ค้าง')))
  }
})

test('11 voters including both spies · 5–5–1 goes to a two-person runoff, 6–5 decides it', () => {
  const room = roomWith(11)
  start(room, {spies:2})
  act(room, room.host, 'advance')
  act(room, room.host, 'advance')
  const [spy, ally] = room.game.spies
  const staff = room.players.map(p => p.id).filter(id => id !== spy && id !== ally)
  const [rival, third] = staff
  function voteAll(time, runoff) {
    act(room, spy, 'vote', {target:rival}, time)
    act(room, rival, 'vote', {target:spy}, time)
    for (const [i, voter] of staff.slice(1).entries()) {
      act(room, voter, 'vote', {target:i < 4 ? spy : rival}, time)
    }
    act(room, ally, 'vote', {target:runoff ? spy : third}, time)
    assert.equal(room.phase, 'count')
    assert.equal(room.game.votes.length, 11)
  }
  voteAll(0, false)
  const firstCount = room.deadline
  tick(room, firstCount)
  assert.equal(room.phase, 'tie')
  assert.deepEqual(new Set(view(room, null).candidates), new Set([spy, rival]))
  const runoffTime = firstCount + 30_000
  tick(room, runoffTime)
  assert.equal(room.phase, 'vote')
  assert.throws(() => act(room, ally, 'vote', {target:third}, runoffTime))
  voteAll(runoffTime, true)
  tick(room, room.deadline)
  assert.equal(room.phase, 'last')
  assert.equal(view(room, null).caught, spy)
})
