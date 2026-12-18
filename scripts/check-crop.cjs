const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
(async () => {
  const server = require('../server.cjs').createServer({ dataDir: 'off' });
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      (require('node:fs').existsSync('/usr/bin/chromium')
        ? '/usr/bin/chromium'
        : undefined),
  });
  try {
    require('node:fs').mkdirSync('test-results', { recursive: true });
    const p = await browser.newPage({ reducedMotion: 'reduce' });
    const { port } = await server.listen(0, '127.0.0.1');
    await p.goto('http://127.0.0.1:' + port + '/lobby.css');
    await p.setContent(
      '<link rel="stylesheet" href="play.css"><link rel="stylesheet" href="lobby.css"><main style="height:calc(100vh - 60px)"></main><link rel="stylesheet" href="arena.css"><script src="arena.js"></script><script src="cast.js"></script><script src="lobby.js"></script>',
    );
    for (const [width, height] of [
      [476, 1100],
      [320, 640],
      [390, 844],
      [360, 1000],
      [1440, 810],
    ]) {
      await p.setViewportSize({ width, height });
      for (const n of [4, 5, 8, 11, 1, 2, 3, 6, 7, 9, 10]) {
        const result = await p.evaluate(async (n) => {
          const players = Array.from({ length: n }, (_, i) => ({
            id: String(i),
            avatar:
              n === 10 && i === 9 ? 12 : [7, 2, 1, 3, 4, 5, 6, 8, 9, 10, 11][i],
            name: 'Test',
            online: true,
          }));
          lobby(document.querySelector('main'), {
            players,
            me: innerWidth > 900 ? null : '0',
            host: '0',
            code: 'CP1234',
            settings: { spies: 1, minutes: 6, category: 'mixed' },
          });
          return Promise.all(
            [...document.querySelectorAll('.lb-seat')].map(async (s) => {
              const img = s.querySelector('.lb-step img');
              await img.decode();
              const r = img.parentElement.getBoundingClientRect(),
                edge = s.querySelector('.lb-desk').getBoundingClientRect().top;
              return (edge - r.top) / r.height;
            }),
          );
        }, n);
        if (n === 4)
          await p
            .locator('.lb-crew')
            .screenshot({ path: 'test-results/crop-' + width + '.png' });
        assert(
          result.length === n && result.every((v) => v > 0.87 && v <= 1.01),
          JSON.stringify({ width, n, result }),
        );
      }
      console.log(width, 'OK');
      if (width === 1440) {
        for (const n of [4, 5, 6, 7, 8, 9, 10, 11]) {
          await p.evaluate((n) => {
            const root = document.querySelector('main');
            root.style.containerType = 'size';
            root.style.position = 'relative';
            const players = Array.from({ length: n }, (_, i) => ({
              id: String(i),
              avatar:
                n === 10 && i === 9
                  ? 12
                  : [7, 2, 1, 3, 4, 5, 6, 8, 9, 10, 11][i],
              name: 'P' + i,
              online: true,
            }));
            for (let i = 0; i < n; i++) {
              const asker = players[i],
                target = players[(i + 1) % n];
              arena(root, { players, asker: asker.id, target: target.id });
              for (const [role, who] of [
                ['ask', asker],
                ['answer', target],
              ]) {
                const active = root.querySelectorAll(
                  '.ar-slot[data-role=' + role + ']',
                );
                if (
                  active.length !== 1 ||
                  active[0].querySelector('img').dataset.pose !== role ||
                  root.querySelectorAll('img[data-pose=listen]').length !==
                    n - 2 ||
                  Number(active[0].dataset.avatar) !== who.avatar ||
                  root.querySelector('.ar-beam')
                )
                  throw Error('Incorrect highlight');
              }
            }
            arena(root, {
              players,
              asker: String(n - 2),
              target: String(n - 1),
            });
          }, n);
          await p.evaluate(() =>
            Promise.all(
              [...document.querySelectorAll('.ar-sprite')].map((img) =>
                img.decode(),
              ),
            ),
          );
          await p
            .locator('.ar-stage')
            .screenshot({ path: 'test-results/light-' + n + '.png' });
        }
      }
    }
  } finally {
    await browser.close();
    await server.close();
  }
})();
