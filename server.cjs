'use strict';

const { randomBytes, randomInt, createHash, createHmac } = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { pipeline } = require('node:stream');
const QRCode = require('qrcode');
const { Server } = require('socket.io');
const game = require('./game.cjs');
const { TV_HOST } = game;

const publicFiles = new Set(['cast.js', 'sound.js', 'lobby.css', 'lobby.js', 'play.html', 'play.css', 'play.js', 'home.js', 'home.css', 'arena.js', 'arena.css', 'ending.js', 'ending.css', 'notebook.css', 'notebook.js', 'wardrobe.js', 'wardrobe.css', 'outfits.css']);
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg',
  '.webm': 'video/webm', '.mp4': 'video/mp4', '.ogg': 'audio/ogg'
};
function addresses() {
  return Object.values(os.networkInterfaces()).flat().filter(ip => ip?.family === 'IPv4' && !ip.internal).map(ip => ip.address);
}
function originFor(req, publicUrl) {
  if (publicUrl) return publicUrl;
  const scheme = req.headers['x-forwarded-proto']?.split(',')[0] === 'https' ? 'https' : 'http';
  const host = req.headers.host;
  if (!host || !/^[\w.:\[\]-]+$/.test(host)) throw new Error('Invalid host');
  const url = new URL(scheme + '://' + host);
  // A QR code pointing at localhost would otherwise send each phone to itself.
  if (['127.0.0.1','localhost','0.0.0.0','[::1]'].includes(url.hostname)) {
    url.hostname = addresses()[0] || url.hostname;
  }
  return url.origin;
}
function fail(res, code) {
  res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(http.STATUS_CODES[code]);
}
function serveFile(req, res, file) {
  const mime = types[path.extname(file)];
  if (!mime || (!publicFiles.has(file) && !/^assets\/(?:[\w-]+\/)*[\w-]+\.[\w]+$/.test(file))) return fail(res, 404);
  const abs = path.join(__dirname, file);
  fs.stat(abs, (err, stat) => {
    if (err || !stat.isFile()) return fail(res, 404);
    const size = stat.size;
    const etag = '"' + size + '-' + Math.trunc(stat.mtimeMs) + '"';
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Accept-Ranges', 'bytes');
    if (req.headers['if-none-match'] === etag) { res.writeHead(304); return res.end(); }
    let start = 0, end = size - 1, status = 200;
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (range && (range[1] || range[2])) {
      start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
      if (range[1] && range[2]) end = Math.min(end, Number(range[2]));
      if (start > end) {
        res.setHeader('Content-Range', 'bytes */' + size);
        return fail(res, 416);
      }
      status = 206;
      res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + size);
    }
    res.writeHead(status, {'Content-Type': mime, 'Content-Length': end - start + 1});
    if (req.method === 'HEAD' || !size) return res.end();
    pipeline(fs.createReadStream(abs, {start, end}), res, () => {});
  });
}

const hour = 3600000;
const opaque = (n = 32) => randomBytes(n).toString('base64url');
const digest = token => createHash('sha256').update(token).digest('hex');
const roomCode = code => typeof code === 'string' ? code.trim().toUpperCase() : '';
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

function createServer({
  dataDir = process.env.DATA_DIR ?? path.join(__dirname, '.data'),
  publicUrl = process.env.PUBLIC_URL ? new URL(process.env.PUBLIC_URL).origin : '',
  hostGrace = Number(process.env.HOST_GRACE_MS || 15000),
  lobbyGrace = 120000,
  ttl = 3 * hour
} = {}) {
  const rooms = new Map();
  const store = dataDir && dataDir !== 'off' ? path.resolve(dataDir, 'rooms.json') : null;
  let saveTimer, closing = false;
  const server = http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    if (!['GET', 'HEAD'].includes(req.method)) return fail(res, 405);
    const pathname = req.url.split('?')[0];
    if (pathname === '/health') {
      res.writeHead(200, {'Content-Type':'application/json', 'Cache-Control':'no-store'});
      return res.end('{"ok":true}');
    }
    const qr = /^\/qr\/(CP\d{4})\.svg$/.exec(pathname);
    if (qr) {
      if (!rooms.has(qr[1])) return fail(res, 404);
      try {
        const base = originFor(req, publicUrl);
        const url = base + '/?room=' + qr[1];
        const svg = await QRCode.toString(url, {type:'svg', margin:4, errorCorrectionLevel:'M'});
        res.writeHead(200, {'Content-Type':'image/svg+xml', 'Cache-Control':'no-store'});
        return res.end(svg);
      } catch { return fail(res, 400); }
    }
    serveFile(req, res, pathname === '/' ? 'play.html' : pathname.slice(1));
  });
  const io = new Server(server, {
    maxHttpBufferSize: 32768, pingInterval: 10000, pingTimeout: 10000,
    allowRequest(req, cb) {
      const origin = req.headers.origin;
      if (!origin || origin === publicUrl) return cb(null, true);
      try {
        const source = new URL(origin);
        cb(null, ['https:', 'http:'].includes(source.protocol) && source.host === req.headers.host);
      } catch { cb(null, false); }
    }
  });

  // Keep session credentials and socket references separate from game objects. Only
  // opaque token hashes are persisted; only the engine's per-recipient view is sent.
  function session(room) {
    return {room, lastActive: Date.now(), hashes: {}, offline: {}, clients: new Set()};
  }
  let questKey = opaque();
  if (store) {
    fs.mkdirSync(path.dirname(store), {recursive:true, mode:0o700});
    // Keep cosmetic rewards valid across restarts, independently of room expiry.
    const keyPath = path.join(path.dirname(store), 'quest.key');
    if (fs.existsSync(keyPath)) questKey = fs.readFileSync(keyPath, 'utf8');
    else fs.writeFileSync(keyPath, questKey, {mode:0o600, flag:'wx'});
    if (!/^[A-Za-z0-9_-]{43}$/.test(questKey)) throw Error('Invalid quest.key');
    if (fs.existsSync(store)) {
      const snapshot = JSON.parse(fs.readFileSync(store, 'utf8'));
      if (snapshot.version !== 1) throw new Error('Unsupported room snapshot version');
      const now = Date.now();
      for (const entry of snapshot.rooms) {
        if (now - entry.lastActive > ttl) continue;
        const s = Object.assign(session(entry.room), entry);
        for (const p of s.room.players) {
          p.online = false;
          s.offline[p.id] = now;
        }
        if (s.room.host === TV_HOST) s.offline[TV_HOST] = now;
        rooms.set(s.room.code, s);
      }
    }
  }
  function save() {
    clearTimeout(saveTimer);
    saveTimer = null;
    if (!store) return;
    const entries = [...rooms.values()].map(({room,lastActive,hashes}) => ({room,lastActive,hashes}));
    try {
      fs.writeFileSync(store + '.tmp', JSON.stringify({version:1,rooms:entries}), {mode:0o600});
      fs.renameSync(store + '.tmp', store);
    } catch (err) { console.error('Cannot save room snapshot', err.code); }
  }
  function persist() {
    if (store && !saveTimer && !closing) saveTimer = setTimeout(save, 150);
  }
  function proofs(id, kinds) {
    const unlocks = Object.fromEntries(kinds.map(kind => [kind, reward(id,kind)]));
    return {seabus:reward(id), unlocks};
  }
  function broadcast(s, now = Date.now()) {
    const result = s.room.game?.result;
    const prizes = new Map();
    if (result) {
      const {spies, spyWin, ballots} = result;
      for (const player of s.room.players) {
        const {id} = player;
        const spy = spies.includes(id);
        const kinds = [];
        if (spy === spyWin) kinds.push('champ');
        if (!spy && ballots.some(v => v.from === id && spies.includes(v.target))) kinds.push('detective');
        prizes.set(id, kinds);
        // An offline seat can miss the whole reveal. Keep only the earned item
        // names in its private snapshot. Even an empty array earns Developer.
        player.earned = [...new Set([...(player.earned || []), ...kinds])];
      }
    }
    for (const client of s.clients) {
      const view = game.view(s.room, client.data.id, now);
      if (view.me && view.result) Object.assign(view, proofs(view.me,prizes.get(view.me)));
      client.emit('state', view);
    }
    persist();
  }
  function unlink(client, reason) {
    client.data.session?.clients.delete(client);
    client.data = {};
    if (reason) client.emit('removed', reason);
  }
  function tvOnline(s) {
    return s.room.host === TV_HOST && s.offline[TV_HOST] === undefined;
  }
  function transfer(s, now, force = false) {
    if (tvOnline(s)) return false;
    const {room, offline} = s;
    if (room.players.some(p => p.id === room.host && p.online)) return false;
    if (!force && now - offline[room.host] < hostGrace) return false;
    const candidate = room.players.find(p => p.online);
    if (!candidate) return false;
    delete s.hashes[TV_HOST];
    delete offline[TV_HOST];
    room.host = candidate.id;
    return true;
  }
  function dropSeat(s, id) {
    s.room.players = s.room.players.filter(p => p.id !== id);
    delete s.hashes[id];
    delete s.offline[id];
    if (s.room.host === id) {
      s.room.host = s.room.players.find(p => p.online)?.id ?? s.room.players[0]?.id;
    }
    if (!s.room.players.length && s.room.host !== TV_HOST) expire(s);
  }
  function expire(s) {
    for (const client of s.clients) unlink(client, 'ห้องนี้ปิดแล้ว');
    rooms.delete(s.room.code);
    persist();
  }
  function detach(client, intentional) {
    const {session:s, id} = client.data;
    if (!s) return;
    unlink(client);
    if (!id) return;
    const p = s.room.players.find(p => p.id === id);
    const now = Date.now();
    s.lastActive = now;
    if (id === TV_HOST) {
      if (intentional && !s.room.players.length) return expire(s);
      s.offline[id] = now;
      if (intentional) delete s.hashes[id];
      transfer(s, now, intentional);
    } else if (intentional && s.room.phase === 'lobby') dropSeat(s, id);
    else if (p) {
      p.online = false;
      s.offline[id] = now;
      transfer(s, now, intentional);
    }
    if (rooms.has(s.room.code)) broadcast(s, now);
  }
  function maintain(s, now) {
    if (!tvOnline(s) && now - s.lastActive > ttl && !s.room.players.some(p => p.online)) return expire(s);
    let changed = game.tick(s.room, now);
    if (s.room.phase === 'lobby') {
      for (const p of s.room.players) {
        if (!p.online && now - s.offline[p.id] > lobbyGrace) {
          dropSeat(s, p.id);
          changed = true;
        }
      }
    }
    if (rooms.has(s.room.code) && (transfer(s, now) || changed)) broadcast(s, now);
  }
  const clock = setInterval(() => {
    const now = Date.now();
    for (const s of rooms.values()) maintain(s, now);
  }, 200);
  clock.unref();

  // A signed badge is separate from the token used to resume a particular seat.
  const reward = (id, kind='seabus') => id + '.' + createHmac('sha256', questKey).update(kind + ':' + id).digest('base64url');
  const earned = (badge,kind) => typeof badge === 'string' && badge.length === 56 &&
    badge === reward(badge.slice(0,12),kind);
  function checkProfile(room, msg, except) {
    const valid = earned(msg.seabus);
    const accessory = msg.accessory ?? '';
    requireValue(['','star','champ','detective'].includes(accessory),'ไม่มีเครื่องแต่งกายนี้');
    if (accessory) {
      requireValue(accessory === 'star' ? valid : earned(msg.proof,accessory),'ทำภารกิจเพื่อปลดล็อกก่อน');
    }
    return {...profile(room, msg, except, valid), accessory};
  }
  io.on('connection', socket => {
    socket.emit('questKey', digest(questKey).slice(0,16));
    let available = 50, prev = Date.now();
    function on(event, handler) {
      socket.on(event, (msg, ack) => {
        const reply = typeof ack === 'function' ? ack : () => {};
        const now = Date.now();
        try {
          available = Math.min(50, available + (now-prev) / 125);
          prev = now;
          requireValue(available >= 1, 'กดเร็วเกินไป ลองอีกครั้ง');
          available -= 1;
          requireValue(msg && typeof msg === 'object' && !Array.isArray(msg), 'ข้อมูลไม่ถูกต้อง');
          reply({ok:true, ...handler(msg, now)});
        } catch (err) {
          const expected = typeof err.message === 'string' && /[ก-๙]/.test(err.message);
          if (!expected) console.warn('Rejected ' + event, err.name);
          reply({ok:false, error: expected ? err.message : 'คำสั่งไม่ถูกต้อง'});
        }
      });
    }
    function free() { requireValue(!socket.data.session, 'กรุณาออกจากห้องเดิมก่อน'); }
    function find(code) {
      const s = rooms.get(roomCode(code));
      requireValue(s, 'ไม่พบห้องนี้ ตรวจสอบรหัสห้องอีกครั้ง');
      return s;
    }
    function attach(s, id) {
      socket.data = {session:s, id};
      s.clients.add(socket);
      if (id) {
        delete s.offline[id];
        s.lastActive = Date.now();
        transfer(s, s.lastActive);
        broadcast(s);
      } else socket.emit('state', game.view(s.room, null, Date.now()));
      return {code:s.room.code, id};
    }
    function add(s, player) {
      const token = opaque();
      s.hashes[player.id] = digest(token);
      return {...attach(s, player.id), token};
    }
    function createRoom(msg, tv) {
      free();
      requireValue(rooms.size < 500, 'ห้องเต็มระบบแล้ว ลองอีกครั้งภายหลัง');
      let code;
      do { code = 'CP' + String(randomInt(10000)).padStart(4,'0'); } while (rooms.has(code));
      const p = tv ? {id:TV_HOST} : {...checkProfile({players:[]}, msg), id:opaque(9), online:true};
      const s = session({code, host:p.id, players:tv ? [] : [p]});
      game.init(s.room);
      rooms.set(code, s);
      return add(s,p);
    }
    on('create', msg => createRoom(msg, false));
    on('createTV', msg => createRoom(msg, true));
    on('inspect', msg => {
      const {room} = find(msg.code);
      return {code:room.code, taken:room.players.map(p=>p.avatar), phase:room.phase};
    });
    on('join', msg => {
      free();
      const s = find(msg.code);
      requireValue(s.room.phase === 'lobby', 'เกมเริ่มแล้ว กรุณารอรอบใหม่');
      requireValue(s.room.players.length < 11, 'ห้องเต็มแล้ว');
      const p = {...checkProfile(s.room, msg), id:opaque(9), online:true};
      s.room.players.push(p);
      return add(s,p);
    });
    on('tv', msg => {
      free();
      const s = find(msg.code);
      if (s.room.host === TV_HOST && typeof msg.token === 'string' && digest(msg.token) === s.hashes[TV_HOST]) {
        for (const c of s.clients) {
          if (c.data.id === TV_HOST) unlink(c, 'เปิดจอเจ้าของห้องในหน้าต่างอื่นแล้ว');
        }
        return {...attach(s, TV_HOST), token:msg.token};
      }
      return attach(s, null);
    });
    on('resume', msg => {
      free();
      const s = find(msg.code);
      requireValue(typeof msg.token === 'string', 'ไม่พบสิทธิ์กลับเข้าห้อง');
      const hash = digest(msg.token);
      const p = s.room.players.find(p => s.hashes[p.id] === hash);
      requireValue(p, 'ไม่พบสิทธิ์กลับเข้าห้อง');
      for (const c of s.clients) {
        if (c.data.id === p.id) unlink(c, 'บัญชีนี้เปิดเกมในอีกหน้าต่างแล้ว');
      }
      p.online = true;
      const seat = attach(s, p.id);
      if (p.earned) seat.recovered = proofs(p.id, p.earned);
      return {...seat, token:msg.token};
    });
    on('leave', () => {
      const code = socket.data.session?.room.code;
      detach(socket, true);
      return {code};
    });
    on('act', (msg, now) => {
      const {session:s, id} = socket.data;
      requireValue(s && id, 'จอกลางไม่มีสิทธิ์ควบคุมเกม');
      const {room} = s;
      maintain(s, now);
      if (id === TV_HOST) {
        requireValue(room.host === TV_HOST && !['profile','seat'].includes(msg.type), 'จอทีวีใช้คำสั่งนี้ไม่ได้');
      }
      if (msg.type === 'profile' || msg.type === 'kick' || msg.type === 'seat') {
        requireValue(room.phase === 'lobby', 'เปลี่ยนได้เฉพาะในห้องรอ');
        if (msg.type === 'seat') {
          const to = room.players.findIndex(p => p.id === msg.target);
          const from = room.players.findIndex(p => p.id === id);
          requireValue(to >= 0 && from >= 0, 'ที่นั่งเปลี่ยนแล้ว กรุณาเลือกอีกครั้ง');
          const [me] = room.players.splice(from, 1);
          room.players.splice(to, 0, me);
        } else if (msg.type === 'profile') {
          Object.assign(room.players.find(p => p.id === id), checkProfile(room, msg, id));
        } else {
          requireValue(id === room.host, 'เฉพาะเจ้าของห้องเท่านั้น');
          requireValue(msg.target !== id && room.players.some(p => p.id === msg.target), 'เลือกผู้เล่นคนอื่น');
          for (const c of s.clients) {
            if (c.data.id === msg.target) unlink(c, 'เจ้าของห้องนำคุณออกจากห้องแล้ว');
          }
          dropSeat(s, msg.target);
        }
      } else game.action(room, id, msg, now);
      s.lastActive = now;
      broadcast(s,now);
      return {code:room.code};
    });
    socket.on('disconnect', () => {
      if (!closing) detach(socket, false);
    });
  });
  return {
    listen(port = 3000, host = '0.0.0.0') {
      return new Promise((resolve,reject) => {
        server.once('error', reject);
        server.listen(port, host, () => {
          server.off('error', reject);
          resolve(server.address());
        });
      });
    },
    close() {
      closing = true;
      clearInterval(clock);
      save();
      return new Promise(resolve => io.close(resolve));
    }
  };
}
module.exports = {createServer};

if (require.main === module) {
  const app = createServer();
  const host = process.env.HOST || '0.0.0.0';
  app.listen(Number(process.env.PORT ?? 3000), host).then(({port}) => {
    const local = host === '0.0.0.0' ? '127.0.0.1' : host;
    console.log('Listening on http://' + local + ':' + port);
    if (host === '0.0.0.0') {
      for (const ip of addresses()) console.log('LAN  http://' + ip + ':' + port);
    }
    if (process.env.PUBLIC_URL) console.log('QR  ' + new URL(process.env.PUBLIC_URL).origin);
  }).catch(err => {
    console.error('Cannot start SPY.C9N', err.message);
    process.exitCode = 1;
  });
  for (const signal of ['SIGTERM','SIGINT']) process.once(signal, () => app.close());
}
