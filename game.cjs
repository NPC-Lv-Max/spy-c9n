'use strict'

// The server owns room membership. Never send a room or its internal round
// state over the socket. Only view() produces data safe for each recipient.
const { randomInt, randomUUID } = require('node:crypto')

function shuffled(source) {
  const copy = [...source]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

function ensure(ok, message = 'ทำรายการนี้ไม่ได้ในช่วงนี้') {
  if (!ok) throw new Error(message)
}

const { locations, questions, customRoles } = require('./content.cjs')
// A reserved id outside the player id format. Only the authenticated TV socket can act as this id.
const catalog = [...new Set(locations.map(l=>l.group))].map(name=>({
  name, count:locations.filter(l=>l.group===name).length
}))
const allGroups = catalog.map(g=>g.name)
const TV_HOST = 'tv-host'
const TV_COMMANDS = new Set(['settings', 'start', 'reset', 'next', 'scores', 'answered', 'skip', 'pause', 'resumeGame'])
const EMOJI = ['🤨', '😂', '🍅', '💨', '👀', '❤️', '🚨', '🐛']
const BALLOT_MS = 850
const TURN_HISTORY_LIMIT = 100

function init(room) {
  room.settings = {
    spies: 1, minutes: 6, rounds: 5, categories: [...allGroups], hints: true, reactions: true
  }
  reset(room)
}

function migrateLobby(room) {
  if (!room.settings.categories) {
    const {category, custom, ...rest}=room.settings
    room.settings={...rest, categories:[...allGroups]}
  }
}

function reset(room) {
  migrateLobby(room)
  room.phase = 'lobby'
  room.deadline = null
  room.pausedAt = null
  room.round = 0
  room.stats = {}
  room.history = []
  room.game = null
  for (const player of room.players) player.ready = false
}

function settingsFrom(value) {
  ensure(value && typeof value === 'object', 'ตั้งค่าห้องไม่ถูกต้อง')
  const { spies, minutes, rounds, categories, hints, reactions } = value
  ensure([1, 2].includes(spies) && [3, 5, 6, 8, 10].includes(minutes)
    && [0, 3, 5, 10].includes(rounds)
    && typeof hints === 'boolean' && typeof reactions === 'boolean', 'ตั้งค่าห้องไม่ถูกต้อง')
  ensure(!('custom' in value || 'category' in value) && Array.isArray(categories)
    && categories.length > 0 && categories.length <= allGroups.length
    && new Set(categories).size === categories.length && categories.every(g=>allGroups.includes(g)),
    'เลือกอย่างน้อย 1 หมวดจากรายการ')
  return { spies, minutes, rounds, categories: [...categories], hints, reactions }
}

function pool(settings) {
  // Preserve an unfinished match saved by 0.6.5 until it returns to the lobby.
  if (!settings.categories) {
    const old=locations.filter(l=>settings.category==='mixed'||l.category===settings.category)
    return [...new Set([...old.map(l=>l.name), ...(settings.custom||[])])]
  }
  return locations.filter(l=>settings.categories.includes(l.group)).map(l=>l.name)
}

const ids = room => room.players.map(p => p.id)
const complete = room => room.settings.rounds !== 0 && room.round >= room.settings.rounds

function phase(room, name, deadline = null) {
  room.phase = name
  room.deadline = deadline
}

function startRound(room, now) {
  const players = ids(room)
  const places = pool(room.settings)
  // A hidden randomized bag avoids repeats without giving the spies a clue
  // through the ordering of the public shortlist.
  let choices = places.filter(loc => !room.history.includes(loc))
  if (!choices.length) {
    choices = places.filter(loc => loc !== room.history.at(-1))
    room.history = []
  }
  const location = choices[randomInt(choices.length)]
  room.history.push(location)
  const roles = shuffled(locations.find(l => l.name === location)?.roles ?? customRoles)
  const spies = shuffled(players).slice(0, room.settings.spies)
  if (room.round === 0) {
    room.stats = Object.fromEntries(players.map(id =>
      [id, { score: 0, wins: 0, correct: 0, blamed: 0, tomatoes: 0 }]))
  }
  room.round++
  room.game = {
    roundId: randomUUID(), location, spies,
    roles: Object.fromEntries(players.map(id => [id, spies.includes(id) ? 'สายลับ' : roles.pop()])),
    confirmed: [], asker: null, previous: null, target: null, answered: [], early: [],
    turns: [], turnCount: 0, respondents: [],
    reactions: [], tomatoes: {}, candidates: [], votes: [], runoff: false, shown: 0, caught: null
  }
  phase(room, 'cards', now + 25_000)
}

function beginTalk(room, now) {
  const online = room.players.filter(p => p.online)
  const possible = online.length ? online : room.players
  room.game.asker = possible[randomInt(possible.length)].id
  phase(room, 'talk', now + room.settings.minutes * 60_000)
}

function eligible(room) {
  const g = room.game
  if (g.target) return []
  const valid = room.players.filter(p => p.online && p.id !== g.asker && p.id !== g.previous)
  const fresh = valid.filter(p => !g.answered.includes(p.id))
  return (fresh.length ? fresh : valid).map(p => p.id)
}

function beginVote(room, now, runoff = false) {
  const g = room.game
  if (!runoff) g.candidates = ids(room)
  g.runoff = runoff
  g.votes = []
  g.shown = 0
  phase(room, 'vote', now + 30_000)
}

function beginCount(room, now) {
  const g = room.game
  g.votes = shuffled(g.votes)
  g.countStart = now
  phase(room, 'count', now + BALLOT_MS * g.votes.length + 2_000)
}

function concludeCount(room, now) {
  const g = room.game
  const counts = g.candidates.map(id => g.votes.filter(v => v.target === id).length)
  const highest = Math.max(...counts)
  const leaders = g.candidates.filter((_, i) => counts[i] === highest)
  if (leaders.length > 1) {
    if (g.runoff) return finish(room, true, 'คะแนนเสมออีกครั้ง สายลับหนีรอด')
    g.candidates = leaders
    phase(room, 'tie', now + 30_000)
  } else {
    g.caught = leaders[0]
    if (!g.spies.includes(g.caught)) return finish(room, true, 'ทีมโหวตผิดคน สายลับหนีรอด')
    phase(room, 'last', now + 25_000)
  }
}

function guess(room, name) {
  ensure(!room.history.slice(0,-1).includes(name), 'สถานที่นี้ออกไปแล้ว')
  ensure(pool(room.settings).includes(name), 'เลือกสถานที่จากรายชื่อเท่านั้น')
  const correct = name === room.game.location
  finish(room, correct, correct ? 'สายลับทายสถานที่ถูก' : 'สายลับทายสถานที่ผิด', name)
}

function finish(room, spyWin, reason, guess = null) {
  const g = room.game
  const gains = {}
  // Only the decisive ballot scores. A runoff never doubles the voting bonus.
  for (const { id } of room.players) {
    const stats = room.stats[id]
    const spy = g.spies.includes(id)
    let gain = 0
    if (spy && spyWin) {
      stats.wins++
      gain = guess ? 8 : 6
    }
    if (!spy) {
      if (!spyWin) gain += 3
      stats.blamed += g.votes.filter(v => v.target === id).length
      if (g.votes.some(v => v.from === id && g.spies.includes(v.target))) {
        stats.correct++
        gain++
      }
    }
    stats.score += gain
    gains[id] = gain
  }
  g.result = {
    spies: g.spies, location: g.location, roles: g.roles, spyWin, reason,
    guess, gains, ballots: g.votes, caught: g.caught
  }
  phase(room, 'reveal')
}

function awards(room) {
  const metrics = [
    ['MVP', 'score'],
    ['เนียนเหมือนทำงาน', 'wins'],
    ['นักสืบแห่ง Code Passion', 'correct'],
    ['แพะประจำบริษัท', 'blamed'],
    ['เป้าหมายของสังคม', 'tomatoes']
  ]
  const players = ids(room)
  return metrics.flatMap(([title, field]) => {
    const max = Math.max(...players.map(id => room.stats[id][field]))
    return max > 0 ? [{ title, winners: players.filter(id => room.stats[id][field] === max) }] : []
  })
}

function roundAwards(room) {
  const { result, tomatoes = {} } = room.game
  const votes = Object.fromEntries(ids(room).map(id =>
    [id, result.ballots.filter(b => b.target === id).length]))
  const prizes = []
  // A correct last guess saves the team, but a spy was still caught.
  if (result.spyWin && result.ballots.length && !result.spies.includes(result.caught)) {
    const winners = result.spies.filter(id => votes[id] === 0)
    if (winners.length) prizes.push({ kind: 'stealth', title: 'สายลับเนียนกริบ', winners, value: 0 })
  }
  for (const [kind, title, counts] of [
    ['suspect', 'ผู้ต้องสงสัยอันดับหนึ่ง', votes],
    ['tomato', 'ขวัญใจมะเขือเทศ', tomatoes]
  ]) {
    const value = Math.max(0, ...Object.values(counts))
    if (value) prizes.push({ kind, title, winners: ids(room).filter(id => counts[id] === value), value })
  }
  return prizes
}

// All clocks are on the server. Deadlines advance from the previous deadline
// rather than the poll time, including when the server wakes after a pause.
function advance(room, now) {
  switch (room.phase) {
    case 'cards': return beginTalk(room, now)
    case 'talk': return beginVote(room, now)
    case 'vote': return beginCount(room, now)
    case 'count': return concludeCount(room, now)
    case 'tie': return beginVote(room, now, true)
    case 'last': return finish(room, false, 'หมดเวลา สายลับทายสถานที่ไม่ทัน')
    default: throw new Error('ไม่มีช่วงจับเวลาให้ข้าม')
  }
}

function tick(room, now = Date.now()) {
  if (room.pausedAt != null) return false
  let changed = false
  while (room.deadline != null && now >= room.deadline) {
    advance(room, room.deadline)
    changed = true
  }
  const g = room.game
  if (room.phase === 'count') {
    const shown = Math.min(g.votes.length, Math.floor((now - g.countStart) / BALLOT_MS))
    if (g.shown < shown) {
      g.shown = shown
      changed = true
    }
  }
  if (room.phase === 'talk' && g.reactions.length) {
    const length = g.reactions.length
    g.reactions = g.reactions.filter(r => now - r.at < 5000)
    if (length !== g.reactions.length) changed = true
  }
  return changed
}

function talkAction(room, id, msg, now) {
  const g = room.game
  const { type, target, emoji } = msg
  switch (type) {
    case 'ask':
      ensure(id === g.asker && eligible(room).includes(target), 'ยังถามคนนี้ไม่ได้')
      if (g.answered.includes(target)) g.answered = []
      g.target = target
      return
    case 'answered':
      ensure(g.target && (id === g.target || id === room.host), 'รอคนที่ถูกถามตอบก่อน')
      // Unlike answered, these span the entire round. Older saved rooms have no log.
      g.turns ??= []
      g.respondents ??= []
      g.turns.push({ from: g.asker, target: g.target })
      if (g.turns.length > TURN_HISTORY_LIMIT) g.turns.shift()
      g.turnCount = (g.turnCount ?? 0) + 1
      if (!g.respondents.includes(g.target)) g.respondents.push(g.target)
      g.answered.push(g.target)
      g.previous = g.asker
      g.asker = g.target
      g.target = null
      return
    case 'skip': {
      ensure(id === room.host && !g.target && !room.players.some(p => p.id === g.asker && p.online))
      const choices = eligible(room)
      g.asker = choices.length ? choices[randomInt(choices.length)] : room.players.find(p => p.online)?.id ?? g.asker
      g.previous = null
      return
    }
    case 'early':
      g.early = g.early.includes(id) ? g.early.filter(v => v !== id) : [...g.early, id]
      if (g.early.length > room.players.length / 2) beginVote(room, now)
      return
    case 'guess':
      ensure(g.spies.includes(id), 'เฉพาะสายลับที่ทายสถานที่ได้')
      return guess(room, msg.location)
    case 'react':
      ensure(room.settings.reactions && EMOJI.includes(emoji), 'ใช้รีแอ็กชันนี้ไม่ได้')
      ensure(target !== id && ids(room).includes(target), 'เลือกเพื่อนในห้อง')
      ensure(!g.reactions.some(r => r.from === id && now - r.at < 5000), 'เว้นช่วงส่ง 5 วินาที')
      g.reactions.push({ from: id, target, emoji, at: now })
      if (emoji === '🍅') {
        room.stats[target].tomatoes++
        g.tomatoes ??= {} // A saved round from before per-round prizes.
        g.tomatoes[target] = (g.tomatoes[target] ?? 0) + 1
      }
      return
    default: throw new Error('ใช้คำสั่งนี้ระหว่างสืบสวนไม่ได้')
  }
}

function action(room, id, msg, now = Date.now()) {
  ensure(msg && typeof msg.type === 'string', 'คำสั่งไม่ถูกต้อง')
  const player = room.players.find(p => p.id === id)
  if (id === TV_HOST) {
    ensure(room.host === TV_HOST && TV_COMMANDS.has(msg.type), 'จอทีวีใช้คำสั่งนี้ไม่ได้')
  } else ensure(player && player.online, 'กรุณาเข้าห้องก่อน')
  const before = room.phase
  tick(room, now)
  ensure(before === room.phase, 'หมดเวลาสำหรับขั้นตอนนี้แล้ว')
  const { type } = msg
  const g = room.game
  if (['settings', 'start', 'reset', 'next', 'advance', 'scores', 'pause', 'resumeGame'].includes(type)) {
    ensure(id === room.host, 'เฉพาะเจ้าของห้องเท่านั้น')
  }
  if (type === 'reset' && room.phase !== 'lobby') return reset(room)
  if (type === 'resumeGame') {
    ensure(room.pausedAt != null, 'เกมไม่ได้พักอยู่')
    const delay = Math.max(0, now - room.pausedAt)
    room.deadline += delay
    if (room.phase === 'count') g.countStart += delay
    if (room.phase === 'talk') {
      // Retain the remaining cooldown, without replaying a pre-pause effect.
      for (const r of g.reactions) {
        r.at += delay
        r.hidden = true
      }
    }
    room.pausedAt = null
    return
  }
  ensure(room.pausedAt == null, 'กำลังพักเกม รอเจ้าของห้องเล่นต่อ')
  if (type === 'pause') {
    ensure(room.deadline != null, 'พักได้เฉพาะช่วงที่จับเวลา')
    room.pausedAt = now
    return
  }
  if (type === 'advance') {
    ensure(room.phase !== 'last' || !room.players.some(p => p.id === g.caught && p.online),
      'รอสายลับทายสถานที่ก่อน')
    return advance(room, now)
  }
  switch (room.phase) {
    case 'lobby':
      migrateLobby(room)
      if (type === 'settings') {
        room.settings = settingsFrom(msg.settings)
        return
      }
      if (type === 'ready') {
        ensure(typeof msg.ready === 'boolean')
        player.ready = msg.ready
        return
      }
      ensure(type === 'start')
      ensure(room.players.length >= 4 && room.players.length <= 11, 'ต้องมีผู้เล่น 4 ถึง 11 คน')
      ensure(room.players.every(p => p.online && p.ready), 'รอทุกคนเข้าห้องและกดพร้อม')
      return startRound(room, now)
    case 'cards':
      ensure(type === 'confirm')
      if (!g.confirmed.includes(id)) g.confirmed.push(id)
      if (g.confirmed.length === room.players.length) beginTalk(room, now)
      return
    case 'talk':
      return talkAction(room, id, msg, now)
    case 'vote':
      ensure(type === 'vote' && msg.target !== id && g.candidates.includes(msg.target), 'โหวตให้คนนี้ไม่ได้')
      ensure(!g.votes.some(v => v.from === id), 'คุณลงคะแนนแล้ว')
      g.votes.push({ from: id, target: msg.target })
      if (g.votes.length === room.players.length) beginCount(room, now)
      return
    case 'last':
      ensure(type === 'guess' && g.caught === id, 'เฉพาะสายลับที่ถูกจับเท่านั้น')
      return guess(room, msg.location)
    case 'reveal':
      if (type === 'next' && !complete(room)) return startRound(room, now)
      ensure(type === 'scores')
      return phase(room, 'scores')
    case 'scores':
      ensure(type === 'next' && !complete(room), 'ครบจำนวนรอบแล้ว')
      return startRound(room, now)
    default:
      throw new Error('รอให้จบช่วงนี้ก่อน')
  }
}

function view(room, id, now = Date.now()) {
  if (room.phase==='lobby') migrateLobby(room)
  const { code, host, phase, deadline, round, settings, game: g } = room
  const me = ids(room).includes(id) ? id : null
  const players = room.players.map(({ id, name, avatar, accessory = '', online, ready }) =>
    ({ id, name, avatar, accessory, online, ready: !!ready, score: room.stats[id]?.score ?? 0 }))
  const paused = room.pausedAt != null
  const out = { code, host, me, players, phase, now, deadline, paused, round, settings, locations: pool(settings) }
  if (phase==='lobby') out.catalog=catalog
  out.groups = out.locations.map(name => locations.find(l => l.name === name)?.group ?? 'เพิ่มเอง')
  // The final history entry is the current secret.
  out.used = room.history.slice(0,-1).map((name,i)=>({name, round: round-room.history.length+1+i}))
  if (paused) out.remainingMs = deadline - room.pausedAt
  if (id === TV_HOST && host === TV_HOST) out.tvHost = true
  if (g) out.roundId = g.roundId ?? null
  if (g && phase !== 'cards') {
    out.turns = (g.turns ?? []).map(({ from, target }) => ({ from, target }))
    out.turnCount = g.turnCount ?? 0
    out.respondents = [...(g.respondents ?? [])]
  }
  if (me && ['cards', 'talk', 'vote', 'count', 'tie', 'last'].includes(phase)) {
    const spy = g.spies.includes(me)
    out.secret = {
      spy, ally: spy ? g.spies.find(s => s !== me) ?? null : null,
      location: spy ? null : g.location,
      role: spy ? null : g.roles[me]
    }
  }
  switch (phase) {
    case 'cards':
      out.confirmed = g.confirmed
      break
    case 'talk':
      Object.assign(out, {
        asker: g.asker, target: g.target, eligible: eligible(room), early: g.early,
        hints: settings.hints ? questions : [],
        reactions: paused ? [] : g.reactions.filter(r => !r.hidden && now - r.at < 4000)
      })
      break
    case 'vote':
      Object.assign(out, {
        candidates: g.candidates, voted: g.votes.map(v => v.from),
        myVote: g.votes.find(v => v.from === me)?.target ?? null
      })
      break
    case 'count':
      out.candidates = g.candidates
      out.ballots = g.votes.slice(0, g.shown)
      break
    case 'tie':
      out.candidates = g.candidates
      break
    case 'last':
      out.caught = g.caught
      break
    case 'reveal':
    case 'scores':
      out.result = g.result
      out.finished = complete(room)
      if (phase === 'scores') Object.assign(out, {
        awards: awards(room), roundAwards: roundAwards(room)
      })
      break
  }
  return out
}

module.exports = { TV_HOST, init, action, tick, view }
