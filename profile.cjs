'use strict';
const requireValue = (ok, message) => { if (!ok) throw new Error(message); };
function profile(room, msg, except, unlocked) {
  const name = typeof msg.name === 'string' ? msg.name.trim().normalize('NFC') : '';
  const avatar = msg.avatar;
  requireValue(name && [...name].length <= 20 && !/[<>\p{Cc}\u200b\u202a-\u202e\u2066-\u2069]/u.test(name),
    'กรุณาใส่ชื่อเล่น 1–20 ตัวอักษร');
  requireValue(Number.isInteger(avatar) && avatar >= 1 && avatar <= 12, 'กรุณาเลือกตัวละคร');
  requireValue(avatar !== 12 || unlocked, 'เล่นให้จบ 1 รอบเพื่อปลดล็อกตัวละครลับ');
  const others = room.players.filter(p => p.id !== except);
  requireValue(!others.some(p => p.avatar === avatar), 'ตัวละครนี้มีคนเลือกแล้ว');
  requireValue(!others.some(p => p.name.toLowerCase() === name.toLowerCase()), 'ชื่อนี้มีคนใช้แล้ว');
  return {name, avatar, ready: false};
}

module.exports = profile;
