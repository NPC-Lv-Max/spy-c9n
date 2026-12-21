'use strict';

// Exercise the end screens in isolation, without waiting for a voting round.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const { createServer } = require('../server.cjs');

const out = process.env.OUT || path.resolve(__dirname, '..', 'test-results');
const cases = [
  { name: 'tv', width: 1440, height: 810, tv: true, leaders: 2 },
  { name: 'phone', width: 390, height: 844, spyWin: true, leaders: 1 },
  { name: 'reduced', width: 320, height: 640, reduced: true, leaders: 4 },
];

function fixture({ tv, spyWin = false, leaders }) {
  const spies = ['p7', 'p12'];
  const gains = {},
    roles = {};
  const players = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12].map((avatar, i) => {
    const id = 'p' + avatar;
    const spy = spies.includes(id);
    gains[id] = spy ? (spyWin ? 8 : 0) : spyWin ? 0 : 3;
    roles[id] = spy ? 'สายลับ' : i === 0 ? 'ผู้จัดการปั๊ม' : 'ลูกค้า';
    return {
      id,
      avatar,
      name: 'เพื่อน' + avatar,
      score: i < leaders ? 16 : 15 - i + (spy && spyWin ? 5 : 0),
    };
  });
  return {
    me: tv ? null : 'p1',
    host: tv ? 'tv' : 'p1',
    tvHost: !!tv,
    round: 3,
    finished: leaders !== 1,
    players,
    result: {
      spies,
      gains,
      roles,
      caught: spies[0],
      ballots: [],
      spyWin,
      reason: spyWin ? 'สายลับทายสถานที่ถูก' : 'สายลับทายสถานที่ผิด',
      location: 'ปั๊มน้ำมัน',
      guess: spyWin ? 'ปั๊มน้ำมัน' : 'ร้านอาหาร',
    },
    awards: [
      { title: 'MVP', winners: players.slice(0, leaders).map((p) => p.id) },
      { title: 'เนียนเหมือนทำงาน', winners: ['p7', 'p12'] },
      { title: 'นักสืบแห่ง Code Passion', winners: ['p2'] },
      { title: 'แพะประจำบริษัท', winners: ['p1'] },
      { title: 'เป้าหมายของสังคม', winners: ['p1', 'p4'] },
    ],
    roundAwards: [
      { kind: 'stealth', title: 'สายลับเนียนกริบ', winners: ['p12'], value: 0 },
      {
        kind: 'suspect',
        title: 'ผู้ต้องสงสัยอันดับหนึ่ง',
        winners: ['p6', 'p7'],
        value: 4,
      },
      { kind: 'tomato', title: 'ขวัญใจมะเขือเทศ', winners: ['p1'], value: 8 },
    ],
  };
}

async function render(page, state, phase, captureTick) {
  await page.evaluate(
    async ({ state, phase, captureTick }) => {
      const root = document.querySelector('main');
      root.dataset.phase = phase;
      document.querySelector('.hud-center').textContent =
        phase === 'reveal' ? 'เฉลย' : 'คะแนนรวม';
      window.actions = [];
      window.ending(
        document.querySelector('.stage'),
        { ...state, phase },
        (key) => window.actions.push(key),
      );
      // Seek the decorative countdown to a reproducible moment before taking its picture.
      if (captureTick) {
        for (const animation of document.getAnimations()) {
          animation.pause();
          animation.currentTime = 1450;
        }
      }
      await document.fonts.ready;
      await Promise.all([...document.images].map((img) => img.decode()));
    },
    { state, phase, captureTick },
  );
}

async function check(browser, url, config) {
  const { name, width, height, tv, reduced, leaders } = config;
  const state = fixture(config);
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile: !tv,
    hasTouch: !tv,
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(9000);
  const shot = (suffix) =>
    page.screenshot({
      path: path.join(out, 'fin-' + name + '-' + suffix + '.png'),
    });
  await page.goto(url + '/ending.css');
  await page.setContent(`<!doctype html><html lang="th"><head>
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <link rel="stylesheet" href="play.css"><link rel="stylesheet" href="ending.css">
    </head><body><main class="game ${tv ? 'tv' : 'mobile'}">
    <header class="hud"><img src="assets/brand/logo.svg" alt="SPY.C9N">
      <div class="hud-center"></div><div class="hud-details">รอบ 3</div></header>
    <div class="stage"></div></main>
    <script src="labels.js"></script><script src="cast.js"></script><script src="ending.js"></script></body></html>`);
  await render(page, state, 'reveal', tv);
  const countdown = page.locator('.fin-count');
  if (reduced) {
    assert(
      await countdown.isHidden(),
      'Reduced motion must skip the countdown',
    );
    assert(await page.locator('.fin-layout').isVisible());
  } else {
    assert(await countdown.isVisible());
    if (tv) {
      await shot('countdown');
      await page.evaluate(() =>
        document.getAnimations().forEach((a) => a.play()),
      );
    }
    await countdown.waitFor({ state: 'hidden' });
  }
  const assertLayout = async () => {
    const rows = page.locator('.fin-row');
    assert.equal(await rows.count(), state.players.length);
    await page.locator('.fin-hero h1').waitFor();
    await page.waitForFunction(() =>
      [...document.querySelectorAll('.fin-row')].every(
        (row) =>
          row.checkVisibility({
            opacityProperty: true,
            visibilityProperty: true,
          }) &&
          row
            .getAnimations()
            .every(
              (anim) =>
                anim.effect.getTiming().iterations === Infinity ||
                anim.playState === 'finished',
            ),
      ),
    );
    const stage = page.locator('.stage');
    // A phone may need to scroll. A TV must show the entire table at once.
    const bounds = await stage.evaluate((el, tv) => {
      if (!tv) el.scrollTop = el.scrollHeight;
      const last = [...el.querySelectorAll('.fin-row')].at(-1);
      const bounds = {
        overflow: el.scrollWidth - el.clientWidth,
        controls: el.querySelector('.fin-action button').getBoundingClientRect()
          .top,
        last: last.getBoundingClientRect().bottom,
      };
      el.scrollTop = 0;
      return bounds;
    }, tv);
    assert(bounds.overflow <= 2, name + ' horizontal overflow');
    assert(bounds.last <= bounds.controls + 1, name + ' scoreboard is clipped');
  };
  await assertLayout();
  const { result } = state;
  assert.equal(
    await page.locator('.fin-hero h1').innerText(),
    result.spyWin ? 'สายลับชนะ!' : 'คนทั่วไปชนะ!',
  );
  assert.equal(
    await page.locator('.fin-infiltrator').count(),
    result.spies.length,
  );
  assert.equal(
    await page.locator('.fin-place > b').innerText(),
    result.location,
  );
  assert.equal(await page.locator('.fin-place b .thai-stack').innerText(), result.location);
  assert.equal(await page.locator('.fin-role .thai-stack').innerText(), 'ผู้จัดการปั๊ม');
  await shot('reveal');
  await page.locator('[data-finale=scores]').click();
  assert.deepEqual(await page.evaluate(() => window.actions), ['scores']);

  await render(page, state, 'scores', false);
  await assertLayout();
  assert.equal(await page.locator('.fin-first').count(), leaders);
  assert.equal(
    await page.locator('.fin-champ').count(),
    leaders > 3 ? 0 : leaders,
  );
  assert.equal(await page.locator('.fin-trophy').count(), leaders > 3 ? 1 : 0);
  await page.waitForFunction(
    (expected) =>
      [...document.querySelectorAll('.fin-total')].every(
        (el, i) => Number(el.textContent) === expected[i],
      ),
    state.players.map((p) => p.score).sort((a, b) => b - a),
  );
  const rows = await page
    .locator('.fin-row')
    .evaluateAll((nodes) =>
      nodes.map((row) => [
        row.querySelector('.fin-name').textContent,
        Number(row.querySelector('.fin-gain').textContent),
        Number(row.querySelector('.fin-total').textContent),
      ]),
    );
  assert.deepEqual(
    rows,
    [...state.players]
      .sort((a, b) => b.score - a.score)
      .map((p) => [p.name, result.gains[p.id], p.score]),
  );
  const panel = page.locator('.fin-honors');
  async function checkAwardFit() {
    if (!tv) return;
    const dimensions = await panel.evaluate((el) => {
      const active = el.querySelector(
        ':scope > div:not(.fin-switch):not([hidden])',
      );
      const controls = document.querySelector('.fin-action button');
      return [
        active.scrollHeight - active.clientHeight,
        active.getBoundingClientRect().bottom -
          controls.getBoundingClientRect().top,
      ];
    });
    assert(
      dimensions.every((value) => value <= 1),
      'TV awards clipped ' + dimensions,
    );
  }
  const roundButton = panel.getByRole('button', { name: 'รางวัลรอบนี้' });
  const totalButton = panel.getByRole('button', { name: 'รางวัลสะสม' });
  assert.equal(await panel.locator('.fin-round-card').count(), 3);
  for (const { kind, winners, value } of state.roundAwards) {
    const card = panel.locator('[data-kind=' + kind + ']');
    assert.equal(
      await card.locator('i').innerText(),
      value + (kind === 'tomato' ? ' ลูก' : ' โหวต'),
    );
    assert.equal(
      await card.locator('strong').innerText(),
      winners
        .map((id) => state.players.find((p) => p.id === id).name)
        .join(' • '),
    );
  }
  await checkAwardFit();
  await shot('scores');
  if (tv && !reduced) {
    await roundButton.evaluate((button) => {
      const timer = button
        .getAnimations({ subtree: true })
        .find((a) => a.animationName === 'fin-rotate-awards');
      timer.finish();
    });
  } else {
    await totalButton.click();
  }
  await panel.locator('.fin-overall').waitFor();
  assert.equal(await totalButton.getAttribute('aria-pressed'), 'true');
  assert.equal(
    await panel.locator('.fin-awards>div').count(),
    state.awards.length,
  );
  await panel
    .locator('.fin-awards>div')
    .evaluateAll((rows) =>
      Promise.all(
        rows.flatMap((row) => row.getAnimations().map((a) => a.finished)),
      ),
    );
  await assertLayout();
  await checkAwardFit();
  await shot('overall');
  await roundButton.click();
  assert.equal(await roundButton.getAttribute('aria-pressed'), 'true');
  assert.equal(await panel.locator('.fin-overall').isHidden(), true);
  assert.deepEqual(await page.evaluate(() => window.actions), []);
  const command = state.finished ? 'reset' : 'next';
  await page.locator('[data-finale=' + command + ']').click();
  assert.deepEqual(await page.evaluate(() => window.actions), [command]);
  // Draw a round without usable highlights, then one with a room-wide tie.
  const tomato = state.roundAwards[2];
  state.roundAwards = [{ ...tomato, value: 0 }];
  await render(page, state, 'scores');
  assert.equal(await panel.count(), 0);
  assert(await page.locator('.fin-awards').isVisible());
  state.players.forEach((p) => {
    p.name = 'เพื่อนร่วมงานคนที่' + p.avatar;
  });
  state.roundAwards = [{ ...tomato, winners: state.players.map((p) => p.id) }];
  await render(page, state, 'scores');
  await assertLayout();
  assert.equal(
    await panel.locator('.fin-round-card strong').textContent(),
    state.players.map((p) => p.name).join(' • '),
  );
  await shot('tied');
  assert.deepEqual(errors, []);
  await page.close();
  console.log('PASS finale', name, width + 'x' + height);
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const server = createServer({ dataDir: 'off' });
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  });
  try {
    const { port } = await server.listen(0, '127.0.0.1');
    for (const config of cases)
      await check(browser, 'http://127.0.0.1:' + port, config);
  } finally {
    await browser.close();
    await server.close();
  }
})();
