'use strict'

// Pure room mutations. The caller authenticates the seat, records heartbeats
// and commits a new room revision only after the transaction succeeds.
const game = require('../game.cjs')
const { TV_HOST } = game
const OFFLINE_MS = 18_000
const TRANSFER_MS = 33_000
const LOBBY_EXPIRY_MS = 120_000

function ensure(ok, message) {
  if (!ok) throw new Error(message)
}

function forget(s, id) {
  delete s.hashes[id]
  delete s.seen[id]
}

function transfer(s, now, force = false) {
  const { room, seen } = s
  const host = room.host
  if (!force && host && seen[host] != null && now - seen[host] < TRANSFER_MS) return false
  const candidate = room.players.find(p => p.online)
  // When nobody is present, keep a disconnected owner's seat resumable.
  if (!candidate && (host === TV_HOST || room.players.some(p => p.id === host))) return false
  const next = candidate?.id ?? room.players[0]?.id ?? null
  if (host === next) return false
  if (host === TV_HOST) forget(s, TV_HOST)
  room.host = next
  return true
}

function remove(s, id, now) {
  const { room } = s
  if (!id) return false
  if (id === TV_HOST) {
    if (room.host !== TV_HOST) return false
    forget(s, id)
    room.host = null
    transfer(s, now, true)
    return true
  }
  const index = room.players.findIndex(p => p.id === id)
  if (index < 0) return false
  if (room.phase === 'lobby') {
    room.players.splice(index, 1)
    forget(s, id)
  } else {
    // Preserve the roster, secret role and seat token until the game ends.
    room.players[index].online = false
    delete s.seen[id]
  }
  if (room.host === id) transfer(s, now, true)
  return true
}

function maintain(s, now) {
  const { room, seen } = s
  let changed = false
  for (const player of room.players) {
    const last = seen[player.id]
    const online = last != null && now - last < OFFLINE_MS
    if (online !== player.online) {
      player.online = online
      changed = true
    }
  }
  if (room.phase === 'lobby') {
    for (const { id } of [...room.players]) {
      if (seen[id] == null || now - seen[id] >= LOBBY_EXPIRY_MS) {
        remove(s, id, now)
        changed = true
      }
    }
  }
  if (transfer(s, now)) changed = true
  // Always advance the authoritative clock, even if presence also changed.
  if (game.tick(room, now)) changed = true
  return changed
}

function act(s, id, msg, now, checkProfile) {
  const { room } = s
  ensure(msg && typeof msg === 'object' && !Array.isArray(msg) &&
    typeof msg.type === 'string', 'คำสั่งไม่ถูกต้อง')
  const player = room.players.find(p => p.id === id)
  if (id === TV_HOST) {
    ensure(room.host === TV_HOST && !['seat', 'profile'].includes(msg.type),
      'จอทีวีใช้คำสั่งนี้ไม่ได้')
  } else {
    ensure(id && player?.online, 'กรุณาเข้าห้องก่อน')
  }
  if (!['seat', 'profile', 'kick'].includes(msg.type)) {
    return game.action(room, id, msg, now)
  }
  ensure(room.phase === 'lobby', 'เปลี่ยนได้เฉพาะในห้องรอ')
  if (msg.type === 'profile') {
    Object.assign(player, checkProfile(room, msg, id))
  } else if (msg.type === 'seat') {
    const to = room.players.findIndex(p => p.id === msg.target)
    ensure(to >= 0, 'ที่นั่งเปลี่ยนแล้ว กรุณาเลือกอีกครั้ง')
    room.players.splice(room.players.indexOf(player), 1)
    room.players.splice(to, 0, player)
  } else {
    ensure(id === room.host, 'เฉพาะเจ้าของห้องเท่านั้น')
    ensure(msg.target !== id && room.players.some(p => p.id === msg.target), 'เลือกผู้เล่นคนอื่น')
    remove(s, msg.target, now)
  }
}

module.exports = { maintain, act, remove }
