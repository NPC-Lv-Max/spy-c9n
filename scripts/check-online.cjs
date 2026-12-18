'use strict';

// ONLINE_URL=https://<game-host> node scripts/check-online.cjs
// Exercises only the HTTP API, in one temporary room, without browser storage.
const assert = require('node:assert/strict');
const { setTimeout: sleep } = require('node:timers/promises');
const url = new URL('/api', process.env.ONLINE_URL || 'http://127.0.0.1:3001');

async function call(type, data = {}, seat, allowed = true) {
  const label = type === 'act' ? 'act/' + data.type : type;
  const body = JSON.stringify({
    type,
    data,
    code: seat?.code ?? data.code,
    token: seat?.token ?? data.token,
  });
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: url.origin },
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    });
    const reply = await response.json().catch(() => null);
    assert.ok(
      typeof reply?.ok === 'boolean',
      label + ' invalid API response, HTTP ' + response.status,
    );
    // Retry only an explicitly rejected write. Never replay a lost response.
    const busy =
      !reply.ok &&
      (response.status === 409 ||
        response.status === 429 ||
        /busy|conflict|ลองใหม่|ลองอีกครั้ง|พร้อมกัน|กำลังอัปเดต|คิว/i.test(reply.error));
    if (busy && attempt < 4) {
      await sleep(100 * 2 ** attempt + Math.random() * 120);
      continue;
    }
    assert.ok(!busy, label + ' room busy after retries');
    assert.ok(
      reply.ok === allowed,
      label +
        (allowed ? ' failed' : ' unexpectedly allowed') +
        ', HTTP ' +
        response.status,
    );
    return reply;
  }
}
const act = (seat, type, data = {}, allowed = true) =>
  call('act', { type, ...data }, seat, allowed);
async function poll(seat) {
  const { state } = await call('poll', {}, seat);
  assert.ok(
    state && state.code === seat.code,
    'poll without revision must return a full state',
  );
  return state;
}

// Wait for all in-flight joins before cleanup, even if one fails.
async function batches(items, fn) {
  for (let i = 0; i < items.length; i += 3) {
    const group = await Promise.allSettled(items.slice(i, i + 3).map(fn));
    const failure = group.find((r) => r.status === 'rejected');
    if (failure) throw failure.reason;
  }
}

function publicView(state) {
  assert.ok(
    state.me === null &&
      !state.secret &&
      !state.seabus &&
      !state.unlocks &&
      !state.recovered,
  );
  assert.ok(
    !state.hashes &&
      !state.game &&
      !state.token &&
      !state.roles &&
      !state.spies,
  );
  assert.ok(
    state.players.every(
      (p) => !p.secret && !p.role && !p.token && !p.earned && !p.proof,
    ),
  );
}

async function run() {
  const hello = await call('hello');
  assert.ok(hello.questKey, 'missing quest key');
  const tv = await call('createTV');
  const { code } = tv;
  const phones = [];
  let playing = false;
  try {
    assert.ok(/^[A-Z0-9]{6}$/.test(code) && tv.token, 'missing TV credentials');
    const spectator = await call('tv', { code });
    assert.ok(!spectator.token && !spectator.state.tvHost);
    publicView(spectator.state);
    await act({ code }, 'start', {}, false);
    const owner = await call('tv', { code, token: tv.token });
    assert.ok(owner.state.tvHost);
    await act(tv, 'settings', {
      settings: { ...owner.state.settings, spies: 2, minutes: 3 },
    });

    await batches(
      Array.from({ length: 11 }, (_, i) => i + 1),
      async (avatar) => {
        const seat = await call('join', {
          code,
          avatar,
          name: 'ทดสอบ' + avatar,
        });
        phones.push({ code, id: seat.id, token: seat.token });
        assert.ok(seat.id && seat.token && seat.state.me === seat.id);
      },
    );
    assert.equal(new Set(phones.map((p) => p.id)).size, 11);
    assert.equal(new Set(phones.map((p) => p.token)).size, 11);
    const info = await call('inspect', { code });
    assert.ok(
      info.phase === 'lobby' && info.taken.length === 11 && !info.token,
    );
    await batches(phones, (p) => act(p, 'ready', { ready: true }));
    const lobby = await poll(tv);
    assert.equal(lobby.players.length, 11);
    assert.ok(lobby.players.every((p) => p.online && p.ready));
    await act(phones[0], 'start', {}, false);
    console.log(
      'PASS TV owner, spectator, 11 concurrent joins in groups, settings and readiness',
    );

    await act(tv, 'start');
    playing = true;
    await act(tv, 'pause');
    const frozen = await poll(tv);
    assert.ok(
      frozen.paused && frozen.phase === 'cards' && frozen.remainingMs > 0,
    );
    publicView(frozen);
    await act(phones[0], 'resumeGame', {}, false);
    await act(phones[0], 'confirm', {}, false);
    await batches(phones, async (p) => {
      const state = await poll(p);
      assert.ok(
        state.me === p.id &&
          state.secret &&
          state.remainingMs === frozen.remainingMs,
      );
      p.secret = state.secret;
    });
    const spies = phones.filter((p) => p.secret.spy);
    const staff = phones.filter((p) => !p.secret.spy);
    assert.equal(spies.length, 2);
    assert.ok(
      spies.every(
        (p) =>
          !p.secret.role &&
          !p.secret.location &&
          p.secret.ally === spies.find((q) => p !== q).id,
      ),
    );
    const location = staff[0].secret.location;
    assert.ok(
      location &&
        staff.every(
          (p) =>
            p.secret.location === location && p.secret.role && !p.secret.ally,
        ),
    );
    const resumed = await call('resume', { code, token: staff[0].token });
    assert.ok(
      resumed.state.me === staff[0].id &&
        resumed.state.secret.location === location &&
        resumed.state.secret.role === staff[0].secret.role &&
        resumed.state.paused,
    );
    if (resumed.token) staff[0].token = resumed.token;
    await act(tv, 'resumeGame');
    await batches(phones, (p) => act(p, 'confirm'));
    const talk = await poll(tv);
    assert.ok(talk.phase === 'talk' && !talk.paused);
    publicView(talk);
    console.log(
      'PASS private roles, two spies, synchronized pause and authenticated seat recovery',
    );

    const asker = phones.find((p) => p.id === talk.asker);
    const target = talk.eligible[0];
    await act(asker, 'ask', { target });
    await act(asker, 'react', { target, emoji: '🍅' });
    const screen = await poll({ code });
    publicView(screen);
    assert.ok(
      !screen.tvHost &&
        screen.target === target &&
        screen.reactions.some(
          (r) => r.from === asker.id && r.target === target && r.emoji === '🍅',
        ),
    );
    await act(tv, 'answered');
    const next = await poll(staff[0]);
    assert.ok(next.turnCount === 1 && next.asker === target);
    await act(staff[0], 'guess', { location }, false);
    await act(spies[0], 'guess', { location });
    const reveal = await poll(tv);
    publicView(reveal);
    assert.ok(
      reveal.phase === 'reveal' &&
        reveal.result.spyWin &&
        reveal.result.location === location,
    );
    await act(tv, 'scores');
    const scores = await poll(tv);
    publicView(scores);
    assert.equal(scores.phase, 'scores');
    assert.ok(
      scores.players.every(
        (p) => p.score === (spies.some((s) => s.id === p.id) ? 8 : 0),
      ),
    );
    assert.ok(
      scores.roundAwards.some(
        (a) =>
          a.kind === 'tomato' && a.value === 1 && a.winners.includes(target),
      ),
    );
    const winner = await poll(spies[0]);
    assert.ok(winner.seabus && winner.unlocks?.champ);
    await act(tv, 'next');
    const round = await poll(tv);
    assert.ok(
      round.round === 2 &&
        round.phase === 'cards' &&
        round.roundId !== talk.roundId,
    );
    await act(tv, 'reset');
    playing = false;
    assert.equal((await poll(tv)).phase, 'lobby');
    console.log(
      'PASS Q&A, reaction, spy guess, scores, prizes, next round and reset',
    );
  } finally {
    // Only release seats created here. Cleanup attempts must continue on any single failure.
    if (playing) await act(tv, 'reset').catch(() => {});
    const results = [];
    await batches(phones, async (p) => {
      results.push(
        await call('leave', {}, p).then(
          () => true,
          () => false,
        ),
      );
    });
    results.push(
      await call('leave', {}, tv).then(
        () => true,
        () => false,
      ),
    );
    if (!results.every(Boolean))
      console.warn('WARN some test seats could not be released');
  }
}

run().catch((error) => {
  // Do not log response bodies, credentials, room numbers or private roles.
  console.error(
    'FAIL',
    error.message,
    error.stack
      ?.split('\n')
      .find((line) => line.includes('check-online.cjs:'))
      ?.trim(),
  );
  process.exitCode = 1;
});
