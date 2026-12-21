'use strict';
// npm run test:ui starts an isolated server with a mobile host, 10 Socket.IO players and a TV.
const { chromium } = require('playwright-core');
const { createServer } = require('../server.cjs');
const { io } = require('socket.io-client');
const assert = require('node:assert/strict');
const fs = require('node:fs');
// A reserved QR destination keeps local network addresses out of shareable screenshots.
const server = createServer({
  dataDir: 'off',
  publicUrl: 'http://game.invalid:3000',
});
const out =
  process.env.OUT ||
  require('node:path').resolve(__dirname, '..', 'test-results');
fs.mkdirSync(out, { recursive: true });
let browser, base, host, tv;
const clients = [],
  pages = [],
  errors = [];
const sleep = (n) => new Promise((resolve) => setTimeout(resolve, n));
async function poll(fn, msg) {
  for (let i = 0; i < 80; i++) {
    if (await fn()) return;
    await sleep(100);
  }
  throw Error(msg);
}
async function page(name, mobile = true) {
  const c = await browser.newContext(
    mobile
      ? {
          viewport: {
            width: +process.env.W || 390,
            height: +process.env.H || 844,
          },
          isMobile: true,
          hasTouch: true,
          deviceScaleFactor: 1,
          locale: 'th-TH',
        }
      : { viewport: { width: 1440, height: 810 } },
  );
  const p = await c.newPage();
  pages.push({ p, name });
  p.on('pageerror', (e) => errors.push(name + ': ' + e.message));
  p.on('response', (r) => {
    if (r.status() >= 400)
      errors.push(name + ': ' + r.status() + ' ' + r.url());
  });
  p.setDefaultTimeout(6000);
  await p.goto(base);
  return p;
}
const button = (p, action) =>
  p
    .locator('[data-do="' + action + '"], [data-finale="' + action + '"]')
    .first();
const click = (p, action) => button(p, action).click();
const menu = (p, action) => p.locator('[data-home="' + action + '"]').click();
// Observe the actual entrance animation, ignoring continuous decorative loops.
async function settled(p, selector) {
  await p.locator(selector).first().waitFor({ state: 'visible' });
  await p.waitForFunction((selector) => {
    const el = document.querySelector(selector);
    return (
      el &&
      Number(getComputedStyle(el).opacity) > 0 &&
      el
        .getAnimations()
        .every(
          (a) =>
            a.playState === 'finished' ||
            a.effect.getTiming().iterations === Infinity,
        )
    );
  }, selector);
}
const shot = async (p, name) => {
  await p.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((i) => i.decode()));
  });
  if (!process.env.FAST)
    await p.screenshot({ path: out + '/' + name + '.png', fullPage: true });
  const overflow = await p.evaluate(
    () =>
      Math.max(
        document.body.scrollWidth,
        document.documentElement.scrollWidth,
      ) - innerWidth,
  );
  if (overflow > 2) errors.push(name + ': page overflow by ' + overflow + 'px');
};
async function phase(name, capture = true) {
  for (const p of [host, tv])
    await p
      .locator('#root[data-phase="' + name + '"]')
      .waitFor({ timeout: 17000 });
  assert.equal(await tv.locator('#hold').count(), 0);
  assert.equal(await tv.locator('#secret').isVisible(), false);
  if (!['reveal', 'scores'].includes(name)) {
    assert.equal(await tv.locator('#root [data-do="places"]').count(), 0);
    assert.equal(await tv.locator('#root [data-do="confirm"]').count(), 0);
  }
  const entrance = {
    cards: '.deck',
    last: '.dealing > .role-card',
    scores: '.fin-hero h1',
    reveal: '.fin-hero h1',
  }[name];
  if (capture && entrance)
    await Promise.all([host, tv].map((p) => settled(p, entrance)));
  if (capture)
    await Promise.all([shot(host, 'host-' + name), shot(tv, 'tv-' + name)]);
  console.log('OK phase', name);
}
async function bot(n, code) {
  const socket = io(base, { transports: ['websocket'], reconnection: false });
  const c = {
    socket,
    act: (type, props = {}) => rpc('act', { type, ...props }),
  };
  async function rpc(name, data) {
    const r = await socket.timeout(5000).emitWithAck(name, data);
    assert.equal(r.ok, true, name + ' ' + data.type + ' ' + r.error);
    return r;
  }
  clients.push(c);
  socket.on('state', (v) => (c.s = v));
  Object.assign(
    c,
    await rpc('join', {
      code,
      avatar: n,
      name: (process.env.LONG ? 'เพื่อนร่วมงานคนที่' : 'เพื่อน') + n,
    }),
  );
  await c.act('ready', { ready: true });
  return c;
}
async function enter(p, mode, code) {
  await menu(p, mode);
  await p.locator('#codeForm input[name=code]').fill(code);
  await p.locator('#codeForm button:not([type=button])').click();
}
async function profile(p, name, n) {
  await p.locator('#profileForm input[name=name]').fill(name);
  await p
    .locator('#profileForm label.pick:has(input[value="' + n + '"])')
    .click();
  await p.locator('#profileForm button:not([type=button])').click();
}
async function checkTVFooter(screen, phase) {
  // The reveal and score screens share their heading and rows.
  const root = screen.locator('#root[data-phase="' + phase + '"]');
  await root.waitFor({ state: 'visible' });
  const row = root.locator('.fin-row').last();
  const control = root.locator('.fin-action button').first();
  await Promise.all([row.waitFor({ state: 'visible' }), control.waitFor({ state: 'visible' })]);
  await settled(screen, '.fin-row:last-child');
  const last = await row.boundingBox();
  const button = await control.boundingBox();
  assert.ok(last.y + last.height <= button.y, 'controls cover the last score');
  assert.ok(button.y + button.height <= screen.viewportSize().height);
}

async function checkBreak(owner, other, label) {
  await click(owner, 'options');
  await click(owner, 'pause');
  const overlay = '#intermission[open]';
  await Promise.all([owner, other].map((p) => p.locator(overlay).waitFor()));
  await settled(owner, overlay);
  const time = await owner.locator(overlay + ' .time').textContent();
  assert.match(time, /^\d+:\d{2}$/);
  assert.equal(await other.locator(overlay + ' .time').innerText(), time);
  assert(!(await button(other, 'resumeGame').isVisible()));
  await other.keyboard.press('Escape');
  assert(await other.locator(overlay).isVisible());
  await shot(owner, label + '-paused');
  await sleep(1100);
  assert.equal(await owner.locator(overlay + ' .time').textContent(), time);
  await click(owner, 'resumeGame');
  await Promise.all(
    [owner, other].map((p) => p.locator(overlay).waitFor({ state: 'hidden' })),
  );
}

async function checkTVHost() {
  const screen = await page('owner', false);
  await menu(screen, 'tv');
  await shot(screen, 'owner-menu');
  await click(screen, 'createTV');
  await screen.waitForURL(/tv=CP/);
  const code = new URL(screen.url()).searchParams.get('tv');
  await screen.locator('.lb-empty.lb-admin').waitFor();
  await shot(screen, 'owner-empty');
  await screen.reload();
  await screen.locator('.lb-empty.lb-admin').waitFor();
  await screen.locator('.lb-qr').click();
  await screen.locator('.lb-zoom[open] button').click();
  await click(screen, 'settings');
  await screen.locator('#settingsForm button:not([type=button])').click();
  await host.goto(base + '/?room=' + code);
  const pick = host.locator('input[name=avatar][value="12"]');
  await pick.waitFor({ state: 'attached' });
  assert.equal(await pick.isEnabled(), true);
  assert.equal(
    await host.locator('.pick-label').last().innerText(),
    'Developer',
  );
  assert.equal(await host.locator('.quest strong').innerText(), 'Developer');
  await shot(host, 'unlocked');
  await host.locator('input[name=avatar][value="12"]').check();
  await host.locator('.wardrobe summary').click();
  await host.locator('input[name=accessory][value=star]').check();
  await host.locator('.wardrobe-preview[data-accessory=star]').waitFor();
  await host
    .locator('.wardrobe')
    .evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await shot(host, 'wardrobe');
  await profile(host, 'Developer', 12);
  await host.locator('.lb-step[data-accessory=star]').waitFor();
  await click(host, 'catalog');
  assert.ok(await host.locator('#placeList h3').count());
  assert.equal(await host.locator('#placeList button').count(),0);
  await click(host,'close');
  await click(host, 'ready');
  const phones = [];
  for (let n = 2; n <= 11; n++) phones.push(await bot(n, code));
  await screen.locator('.lb-all').waitFor();
  assert.equal(await screen.locator('.lb-seat').count(), 11);
  assert.equal(await screen.locator('[data-do="ready"]').isVisible(), false);
  await settled(screen, '.lb-seat:last-child .lb-run');
  await shot(screen, 'owner-full');
  await click(screen, 'start');
  await host.locator('#hold').focus();
  await host.keyboard.down('Space');
  await host.locator('#secret').waitFor();
  await checkBreak(screen, host, 'tv');
  assert(await host.locator('#secret').isHidden());
  await host.keyboard.up('Space');
  await click(host, 'confirm');
  for (const c of phones) await c.act('confirm');
  await screen
    .locator('.ar-slot[data-avatar="12"]')
    .waitFor({ state: 'attached' });
  await poll(() => phones[0].s.phase === 'talk', 'no talk phase');
  const st = phones[0].s;
  const asker = phones.find((c) => c.id === st.asker);
  if (asker) await asker.act('ask', { target: st.eligible[0] });
  else {
    await click(host, 'person:' + st.eligible[0]);
    await click(host, 'ask:' + st.eligible[0]);
  }
  await button(screen, 'answered').waitFor();
  await screen
    .locator('.ar-slot[data-avatar="12"] .ar-portrait[data-accessory=star]')
    .waitFor();
  await shot(screen, 'owner-talk');
  await click(screen, 'answered');
  await poll(() => phones[0].s.asker !== st.asker, 'TV turn change failed');
  const spy = phones.find((c) => c.s.secret.spy);
  const place = phones.find((c) => !c.s.secret.spy).s.secret.location;
  if (spy) await spy.act('guess', { location: place });
  else {
    await click(host, 'places'); await click(host, 'answer');
    const answer = host.getByRole('button', { name: place, exact: true });
    const key = await answer.getAttribute('data-do');
    await answer.click();
    await click(host, 'send:' + key.split(':')[1]);
  }
  await settled(screen, '.fin-hero h1');
  assert.equal(await screen.locator('.quest').count(), 0);
  await checkTVFooter(screen, 'reveal');
  await shot(screen, 'owner-reveal');
  await click(screen, 'scores');
  await settled(screen, '.fin-hero h1');
  await checkTVFooter(screen, 'scores');
  await shot(screen, 'owner-scores');
  await click(screen, 'next');
  await screen.locator('#root[data-phase=cards]').waitFor();
  await click(screen, 'options');
  await click(screen, 'reset');
  await click(screen, 'clear');
  await screen.locator('.lb-admin').waitFor();
  console.log(
    'PASS TV host with 11 players, QR, refresh, Developer, controls, next + reset',
  );
}

async function run() {
  const { port } = await server.listen(
    Number(process.env.UIPORT || 0),
    '127.0.0.1',
  );
  base = 'http://127.0.0.1:' + port;
  browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  });
  host = await page('host');
  await shot(host, 'home');
  await menu(host, 'rules');
  await host.locator('#popup .rules').waitFor();
  await click(host, 'close');
  await click(host, 'music');
  assert.equal(
    await host.evaluate(() => localStorage.getItem('spy-music')),
    'off',
  );
  await click(host, 'music');
  assert.equal(
    await host.evaluate(() => localStorage.getItem('spy-music')),
    'on',
  );
  await menu(host, 'create');
  assert.ok(await host.locator('input[name=avatar][value="12"]').isDisabled());
  assert.equal(await host.locator('.locked .pick-label').innerText(), '???');
  assert.equal(await host.locator('.quest strong').innerText(), '???');
  assert.ok(
    !(await host.locator('#profileForm').innerText()).includes('Developer'),
  );
  assert.equal(await host.locator('.wardrobe input:disabled').count(), 3);
  await shot(host, 'locked');
  await profile(host, 'พี่มาย', 1);
  await host.waitForURL(/room=CP/);
  const code = new URL(host.url()).searchParams.get('room');
  console.log('Created', code);
  await host.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await click(host, 'copy');
  await host.getByText('✓ คัดลอกแล้ว').waitFor();
  assert.equal(await host.evaluate(() => navigator.clipboard.readText()), code);
  tv = await page('tv', false);
  await enter(tv, 'tv', code);
  await tv.waitForURL(/tv=CP/);
  const guest = await page('guest');
  await enter(guest, 'join', code);
  assert.equal(
    await guest
      .locator('#profileForm input[name=avatar][value="1"]')
      .isDisabled(),
    true,
  );
  await profile(guest, 'น้อง', 2);
  await guest.waitForURL(/room=CP/);
  await guest.locator('.lb-seat').nth(1).waitFor();
  assert.equal(await guest.locator('.lb-seat').count(), 2);
  await click(guest, 'options');
  await click(guest, 'leave');
  await guest.locator('[data-home="join"]').waitFor();
  await guest.close();
  for (let n = 2; n <= 11; n++) await bot(n, code);
  const observer = clients[0],
    state = () => observer.s;
  await poll(
    () => state()?.players.length === 11,
    'observer did not receive all 11 players',
  );
  await Promise.all(
    [host, tv].map((p) => p.locator('.lb-seat').nth(10).waitFor()),
  );
  const me = state().host;
  const byId = (id) => clients.find((c) => c.id === id);
  assert.equal(await host.locator('[data-do=seat]').count(),0);
  for(const p of [host,tv])assert.equal(await p.locator('.build-version').innerText(),'v'+require('../package.json').version);
  await click(host, 'settings');
  const form = host.locator('#settingsForm');
  const save = form.locator('[type=submit]');
  const fields = () =>
    form.evaluate((f) => Object.fromEntries(new FormData(f)));
  const initial = await fields();
  await settled(host, '#popup');
  await shot(host, 'settings');
  assert.ok(await form.evaluate((f) => f.scrollWidth <= f.clientWidth + 1));
  await form.locator('[name=spies][value="2"]').check();
  assert.equal(await form.locator('textarea,select[name=category]').count(),0);
  const groups=form.locator('[name=categories]');
  assert.equal(await groups.count(),7);
  for(const input of await groups.all())await input.uncheck();
  assert.ok(await save.isDisabled());
  await groups.nth(0).check();
  await groups.nth(1).check();
  assert.equal(await form.locator('#placeCount').innerText(),'12 สถานที่');
  await form.locator('[name=hints]').uncheck();
  await form.locator('[name=reactions]').uncheck();
  await shot(host, 'settings-options');
  await save.click();
  await poll(() => state().settings.spies === 2, 'two spies not saved');
  await click(host, 'settings');
  assert.deepEqual(await fields(), {
    minutes: initial.minutes,
    rounds: initial.rounds,
    spies: '2',
    categories:'เทคโนโลยี',
  });
  await form.locator('[name=spies][value="1"]').check();
  await form.getByRole('button', { name: 'ยกเลิก' }).click();
  await click(host, 'settings');
  assert.equal((await fields()).spies, '2');
  await form.locator('[name=spies][value="1"]').check();
  assert.equal(await form.locator('[name=categories]:checked').count(),2);
  for(const input of await groups.all())await input.check();
  await form.locator('[name=hints]').check();
  await form.locator('[name=reactions]').check();
  await host.locator('select[name=minutes]').selectOption('3');
  await host.locator('select[name=rounds]').selectOption('3');
  await host.locator('#settingsForm button:not([type=button])').click();
  await poll(() => state().settings.rounds === 3, 'settings not changed');
  await click(host, 'ready');
  await poll(() => state().players.every((p) => p.ready), 'waiting readiness');
  for (const p of [host, tv]) {
    await settled(p, '.lb-host[data-status="check"] .lb-sign');
    const intern = p.locator(
      '.lb-step img[data-avatar="7"][data-pose="listen"]',
    );
    assert.equal(await intern.count(), 1);
    assert.equal(await p.locator('.lb-step img[src$="/07.png"]').count(), 0);
  }
  await phase('lobby');
  await click(host, 'start');
  await phase('cards');
  await poll(
    () => clients.every((c) => c.s?.phase === 'cards' && c.s.secret),
    'not every bot received its card',
  );
  await host.reload();
  await host.locator('#root[data-phase="cards"]').waitFor();
  const hold = host.locator('#hold').first();
  // The card bobs continuously. Aim at its center with a real pointer.
  await hold.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await settled(host, '.deck');
  const rect = await hold.boundingBox();
  await host.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await host.mouse.down();
  await host.locator('#secret').waitFor({ state: 'visible' });
  await settled(host, '#secret .flip');
  await shot(host, 'secret');
  const peek = await host.locator('#secret').innerText();
  const place = clients.find((c) => !c.s.secret.spy).s.secret.location;
  const spy = clients.find((c) => c.s.secret.spy);
  if (spy) {
    assert.equal(await host.locator('#secret .stub h2').textContent(), place);
    assert.match(await host.locator('#secret .stub p').textContent(), /^บทบาท · .+/);
  } else assert.ok(!peek.includes(place));
  assert.ok(!(await tv.locator('#root').innerText()).includes(place));
  await host.mouse.up();
  await host.locator('#secret').waitFor({ state: 'hidden' });
  await hold.focus();
  await host.keyboard.down('Space');
  await host.locator('#secret').waitFor({ state: 'visible' });
  await host.keyboard.up('Space');
  await host.locator('#secret').waitFor({ state: 'hidden' });
  await click(host, 'confirm');
  for (const c of clients) await c.act('confirm');
  await phase('talk');
  const earlyBounds = await button(host, 'early').boundingBox();
  assert(
    earlyBounds.y + earlyBounds.height <= host.viewportSize().height,
    'Early vote below screen',
  );
  await poll(() => state().phase === 'talk', 'observer did not enter talk');
  assert.equal(await tv.locator('.ar-slot').count(), 11);
  assert.equal(
    await tv
      .locator('.ar-slot[data-avatar="7"] img[data-avatar="7"][data-pose]')
      .count(),
    1,
  );
  // Prepare the mobile browser ahead of the timed voting and guess phases.
  const accused = spy ? await page('accused') : host;
  if (spy)
    await accused.evaluate(
      ({ code, token }) => localStorage.setItem('spy-seat-' + code, token),
      { code, token: spy.token },
    );
  if (state().asker !== me) {
    await byId(state().asker).act('ask', { target: me });
    await click(host, 'answered');
    await poll(() => state().asker === me, 'host not asker');
  }
  const target = state().eligible[0];
  const originalTile = await button(host, 'person:' + target).elementHandle();
  const beforeCount = state().turnCount;
  await click(host, 'book');
  assert.equal(await host.locator('.nb-marks li').count(), 10);
  assert.equal(await tv.locator('[data-do="book"]').count(), 0);
  const suspect = 'mark:' + target + ':suspect';
  const trust = 'mark:' + target + ':trust';
  await click(host, suspect);
  await click(host, trust);
  assert.equal(
    await button(host, suspect).getAttribute('aria-pressed'),
    'false',
  );
  await click(host, trust);
  assert.equal(await host.locator('.nb-marks [aria-pressed=true]').count(), 0);
  await click(host, suspect);
  await click(
    host,
    'mark:' + clients.find((c) => c.id !== target).id + ':trust',
  );
  await settled(host, '.nb-marks button[aria-pressed=true]:last-of-type');
  await shot(host, 'notebook');
  await click(host, 'close');
  assert.equal(
    await tv.evaluate(() => sessionStorage.getItem('spy-c9n-notebook')),
    null,
  );
  assert(!JSON.stringify(state()).includes('"suspect"'));
  assert(!JSON.stringify(state()).includes('"trust"'));
  await click(host, 'person:' + target);
  await click(host, 'ask:' + target);
  await poll(() => state().target === target, 'UI question missing');
  const targetName = state().players.find((p) => p.id === target).name;
  await poll(
    async () => (await tv.locator('.ar-to').textContent()) === targetName,
    'TV did not show the selected player',
  );
  await checkBreak(host, tv, 'phone');
  assert.equal(state().target, target);
  await shot(tv, 'tv-question');
  await click(host, 'person:' + target);
  await click(host, 'react:2');
  await poll(
    () =>
      state().reactions.some((r) => r.target === target && r.emoji === '🍅'),
    'UI reaction missing',
  );
  // Sample both animations at the same instant after impact, even when a
  // busy machine takes longer than the entire splash to decode a PNG.
  async function checkTomato(page, selector, shotName) {
    const sticker = page.locator(selector);
    await sticker.evaluate((el) => {
      const animation = el.getAnimations()[0];
      animation.pause();
      animation.currentTime = 1050;
    });
    const face = page.locator('.expression:has(img[data-pose=angry])');
    await face.waitFor({ state: 'visible' });
    const a = await sticker.boundingBox(),
      b = await face.boundingBox();
    const x = b.x + b.width / 2;
    assert.ok(x < a.x || x > a.x + a.width, shotName + ' obscures the face');
    assert.ok(
      await sticker.evaluate(
        (el) => Number(getComputedStyle(el).opacity) > 0.8,
      ),
      shotName + ' faded early',
    );
    await shot(page, shotName);
    await sticker.evaluate((el) => el.getAnimations()[0].play());
  }
  await Promise.all([
    checkTomato(host, '.burst', 'phone-tomato'),
    checkTomato(tv, '.ar-reaction', 'tv-tomato'),
  ]);
  await click(host, 'book');
  await click(host, 'book:history');
  await host.locator('.nb-history em').getByText('ตอนนี้').waitFor();
  await byId(target).act('answered');
  await poll(
    () => state().turnCount === beforeCount + 1,
    'missing completed turn',
  );
  await host
    .locator('.nb-history em')
    .getByText('#' + (beforeCount + 1))
    .waitFor();
  await poll(
    async () =>
      (await tv.locator('.ar-progress b').first().innerText()) ===
      String(beforeCount + 1),
    'TV counter',
  );
  await shot(host, 'turns');
  assert(
    await originalTile.evaluate((el) => el.isConnected),
    'question tile replaced',
  );
  await click(host, 'close');
  await host.reload();
  await host.locator('#talkers').waitFor();
  await click(host, 'book');
  assert.equal(
    await button(host, suspect).getAttribute('aria-pressed'),
    'true',
  );
  await click(host, 'close');

  await click(host, 'hint');
  await click(host, 'close');
  await click(host, 'places');
  const filter=host.locator('#filter');
  for(const spelling of ['ปั้ม','ปั๊ม','ปัม']){
    await filter.fill(spelling);
    const label=host.locator('[data-note] .thai-stack');
    assert.equal(await label.innerText(),'ปั๊มน้ำมัน');
    assert.ok(await label.evaluate(async el=>{
      const font=getComputedStyle(el);
      const loaded=await document.fonts.load('700 17px "Bai Jamjuree"', el.textContent);
      return loaded.length>0 && font.fontFamily.includes('Bai Jamjuree') &&
        parseFloat(font.lineHeight)>=1.5*parseFloat(font.fontSize);
    }));
  }
  await host.locator('[data-note] .thai-stack').click();
  assert.equal(await host.locator('.place-row.cut').count(),1);
  await host.locator('[data-note] .thai-stack').click();
  await filter.fill('');
  await host.locator('[data-note="0"]').click();
  await host.locator('[data-star="1"]').click();
  await click(host,'close');
  await click(host,'places');
  assert.equal(await host.locator('.place-row.cut').count(),1);
  await host.locator('.place-tabs [value=star]').click();
  assert.equal(await host.locator('.place-row').count(),1);
  await host.locator('.place-tabs [value=all]').click();
  await shot(host,'place-notes');
  await host.locator('#filter').fill('โรงพยาบาล');
  assert.equal(await host.locator('.places > :visible').count(), 1);
  await click(host, 'close');
  await click(host, 'early');
  await poll(() => state().early.includes(me), 'host vote request');
  for (const c of clients.slice(0, 5)) await c.act('early');
  await phase('vote');
  await click(host, 'book');
  assert.equal(
    await button(host, suspect).getAttribute('aria-pressed'),
    'true',
  );
  await click(host, 'close');
  const voteTile = await host.locator('.ballots .tile').first().elementHandle();
  const caught = spy?.id || me;
  const innocent = clients.find((c) => c.id !== caught).id;
  const pick = me === caught ? innocent : caught;
  await click(host, 'person:' + pick);
  await click(host, 'vote:' + pick);
  await poll(() => state().voted?.includes(me), 'host vote missing');
  assert.equal(await tv.locator('[data-do^="vote:"]').count(), 0);
  assert(await voteTile.evaluate((el) => el.isConnected), 'vote tile replaced');
  for (const c of clients)
    await c.act('vote', { target: c.id === caught ? innocent : caught });
  await phase('count');
  if (spy) {
    // Transfer the spy's existing seat to a second isolated mobile context for the final guess.
    await accused.goto(base + '/?room=' + code);
    await accused
      .locator('#root:is([data-phase=count],[data-phase=last])')
      .waitFor();
  }
  await phase('last');
  await accused.locator('#filter').waitFor();
  const choices = accused.locator('.place-row [data-do^="guess:"]');
  assert.ok(await choices.count() >= 40);
  assert.ok(await choices.evaluateAll(buttons => buttons.every(b => {
    const style = getComputedStyle(b);
    const [r,g,blue] = style.color.match(/\d+/g).map(Number);
    return Math.max(r,g,blue) < 130 && Number(style.fontWeight) >= 600
      && b.scrollWidth <= b.clientWidth + 1;
  })), 'Answer labels must be dark, bold and fit the buttons');
  await shot(accused,'answer-list');
  await accused.locator('#filter').fill(place);
  const answer = accused.getByRole('button', { name: place, exact: true });
  const guess = await answer.getAttribute('data-do');
  await answer.click();
  await click(accused, 'send:' + guess.split(':')[1]);
  await phase('reveal');
  assert.equal(await tv.locator('.fin-who').textContent(), 'สายลับทายถูกไหม?');
  assert.equal(await host.locator('.quest.complete').count(), 1);
  assert.equal(await tv.locator('.quest').count(), 0);
  assert.equal(await tv.locator('.fin-place > b').innerText(), place);
  assert.equal(await tv.locator('.fin-place strong').innerText(), place);
  assert.equal(await tv.locator('.fin-hero h1').innerText(), 'สายลับชนะ!');
  await click(host, 'book');
  assert.equal(await host.locator('.nb-marks button').count(), 0);
  assert.equal(await host.locator('.nb-choice[data-mark=suspect]').count(), 1);
  assert.equal(await host.locator('.nb-role').count(), 10);
  await shot(host, 'review');
  await click(host, 'close');
  await click(host, 'scores');
  await phase('scores');
  for (const p of [host, tv]) {
    assert.equal(
      await p.locator('.fin-round-card[data-kind=tomato]').count(),
      1,
    );
    assert.equal(
      await p.locator('.fin-round-card[data-kind=suspect]').count(),
      1,
    );
  }
  console.log('PASS pause, reaction and round awards');
  await click(host, 'next');
  await phase('cards', false);
  assert.equal(
    await host.evaluate(() => sessionStorage.getItem('spy-c9n-notebook')),
    null,
  );
  console.log(
    'PASS private notebook, reload, turn log, controls, review and new round',
  );
  await click(host, 'options');
  await host.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      configurable: true,
    }),
  );
  await host.locator('#popup [data-do=copy]').click();
  await host.locator('#popup').getByText('✓ คัดลอกแล้ว').waitFor();
  await host.evaluate(() => delete navigator.clipboard);
  assert.equal(await host.evaluate(() => navigator.clipboard.readText()), code);
  await click(host, 'reset');
  await click(host, 'clear');
  await phase('lobby', false);
  await checkTVHost();
  assert.deepEqual(errors, []);
  console.log(
    'PASS SPY.C9N 11 participants and TV, reload, private card, Q&A, emoji, vote, spy final guess, scoring, next + reset',
  );
}
run()
  .catch(async (err) => {
    console.error(err, errors);
    for (const { p, name } of pages)
      if (!p.isClosed()) {
        console.log(name, (await p.locator('body').innerText()).slice(-500));
        await p
          .screenshot({ path: out + '/error-' + name + '.png', fullPage: true })
          .catch(() => {});
      }
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const c of clients) c.socket.disconnect();
    await browser?.close();
    await server.close();
  });
