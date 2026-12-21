// All sound shares one gesture-unlocked AudioContext, including the MP3.
// Keep cues independent of secret data: card flips always sound identical.
(() => {
  let enabled = true;
  try { enabled = localStorage.getItem('spy-music') !== 'off'; } catch {}
  let context, output, noise, music, song, fetching, game;
  let soundtrack, pulse, lastTick, lastReaction = -Infinity;
  const voices = new Set();
  const visible = () => enabled && !document.hidden;
  const active = () => visible() && context && context.state !== 'closed';
  const hz = key => 440 * 2 ** ((key - 69) / 12);

  function unlock() {
    if (!visible()) return;
    if (!context) {
      try {
        context = new (window.AudioContext || window.webkitAudioContext)();
      } catch { return; }
      output = context.createGain();
      output.connect(context.destination);
      music = context.createGain();
      music.gain.value = 0;
      music.connect(output);
      noise = context.createBuffer(1, context.sampleRate / 2, context.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      // Prime Safari with a silent sample from the user gesture.
      const silent = context.createBufferSource();
      silent.buffer = context.createBuffer(1, 1, context.sampleRate);
      silent.connect(output);
      silent.start();
    }
    if (context.state !== 'running') context.resume().catch(() => {});
    if (!soundtrack) arrange();
    if (!song && !fetching) {
      fetching = true;
      fetch('assets/music/night-shift.mp3')
        .then(response => response.arrayBuffer())
        .then(bytes => context.decodeAudioData(bytes))
        .then(buffer => {
          song = context.createBufferSource();
          song.buffer = buffer;
          song.loop = true;
          song.connect(music);
          song.start();
        })
        .catch(() => { fetching = false; });
    }
  }

  // Fades each individual voice, including a filtered-noise burst for tactile sounds.
  function play(freq, delay, length, peak, wave = 'sine', end = freq) {
    const t = context.currentTime + delay;
    const env = context.createGain();
    env.gain.setValueAtTime(.00001, t);
    env.gain.linearRampToValueAtTime(peak, t + Math.min(.009, length / 4));
    env.gain.exponentialRampToValueAtTime(.00001, t + length);
    env.connect(output);
    let source;
    if (wave === 'noise') {
      source = context.createBufferSource();
      source.buffer = noise;
      const band = context.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = freq;
      source.connect(band).connect(env);
    } else {
      source = context.createOscillator();
      source.type = wave;
      source.frequency.setValueAtTime(freq, t);
      if (end !== freq) source.frequency.exponentialRampToValueAtTime(end, t + length * .65);
      source.connect(env);
    }
    voices.add(source);
    source.onended = () => { voices.delete(source); env.disconnect(); };
    source.start(t);
    source.stop(t + length + .01);
  }
  function silenceNotes() {
    clearInterval(pulse);
    for (const source of voices) source.stop();
    voices.clear();
  }
  function chime(keys, start = 0, step = .08, level = .065) {
    keys.forEach((key, i) => {
      const t = start + step * i;
      play(hz(key), t, .44, level, 'triangle');
      play(hz(key + 12), t, .19, level * .22);
    });
  }

  // Quiet, syncopated 112 BPM ostinato. The Web Audio clock handles timing;
  // the timer only queues notes just ahead, never catching up missed beats.
  function suspense() {
    const roots = [38, 38, 43, 45, 38, 46, 40, 45];
    const mallets = [74, 77, 76, 73, 81, 77, 76, 73];
    let next = context.currentTime + .18, cursor = 0;
    function fill() {
      const now = context.currentTime;
      if (next < now) next = now + .01;
      while (next <= now + .22) {
        const bar = Math.floor(cursor / 8) % 8, step = cursor % 8;
        const at = next - now;
        if ([0, 3, 4, 6].includes(step)) {
          const base = roots[bar] + (step === 3 ? 12 : step === 6 ? 7 : 0);
          play(hz(base), at, step === 0 ? .63 : .38, .081, 'triangle');
          play(hz(base + 12), at, .29, .023);
          if (step === 0 || step === 4) play(142, at, .25, .067, 'sine', 50);
        }
        if (step === 2 || step === 6) play(2100, at, .19, .038, 'noise');
        if (step === 5 || step === 7 && bar % 2) {
          chime([mallets[bar] + (step === 5 ? 0 : -12)], at, 0, .032);
        }
        next += 30 / 112;
        cursor++;
      }
    }
    fill();
    pulse = setInterval(fill, 110);
  }

  function arrange() {
    if (!active()) return;
    const phase = game?.phase || 'home';
    const mode = game?.paused ? 'paused' : ['vote', 'count', 'tie', 'last'].includes(phase) ? 'suspense' : phase;
    output.gain.setTargetAtTime(game?.me ? .38 : .92, context.currentTime, .02);
    if (soundtrack === mode) return;
    silenceNotes();
    soundtrack = mode;
    music.gain.setTargetAtTime(({home:.28, lobby:.24, cards:.1, talk:.09, scores:.24})[mode] || 0,
      context.currentTime, .08);
    if (mode === 'suspense') suspense();
  }

  function cue(key) {
    if (!active()) return;
    switch (key) {
      case 'click': play(720, 0, .065, .04, 'sine', 410); break;
      case 'card':
        play(1650, 0, .14, .16, 'noise');
        play(2900, .065, .23, .13, 'noise');
        chime([69, 74], .105, .06, .047);
        break;
      case 'error': chime([60, 56], 0, .11); break;
      case '🍅':
        play(490, 0, .48, .048, 'sine', 980);
        play(290, .52, .29, .14, 'triangle', 66);
        play(760, .52, .32, .19, 'noise');
        play(390, .61, .2, .071, 'sine', 195);
        break;
      case '❤️': chime([74, 81, 86], 0, .07, .04); break;
      case '🚨': play(550, 0, .32, .053, 'triangle', 910); break;
      case '🐛': case '👀': chime([77, 74, 77], 0, .05, .037); break;
      case '😂': case '🤨': case '💨': play(295, 0, .31, .068, 'triangle', 820); break;
    }
  }

  function reveal(won) {
    const start = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 3;
    for (let i = 0; i < start; i++) {
      play(170, i, .54, .13, 'sine', 61);
      play(650, i, .22, .13, 'noise');
    }
    if (won) {
      chime([62, 66, 69, 74, 81], start, .105, .103);
      chime([50, 66, 69, 74], start + .78, .017, .073);
      play(4200, start, .48, .091, 'noise');
    } else {
      chime([65, 64, 63], start, .18, .085);
      play(hz(62), start + .55, .93, .112, 'triangle', hz(58));
      play(hz(50), start + .55, 1.1, .087);
    }
  }

  function state(next, prev) {
    game = next;
    const changed = next?.phase !== prev?.phase || next?.round !== prev?.round;
    if (changed) lastTick = null;
    if (!active()) return;
    arrange();
    if (!next || next.paused) return;
    const {phase} = next;
    if (changed) {
      if (phase === 'cards') cue('card');
      if (phase === 'talk') chime([62, 69, 74]);
      if (phase === 'vote') chime([62, 61, 57], 0, .14);
      if (phase === 'last' || phase === 'tie') chime([62, 65, 64], 0, .125);
      if (phase === 'reveal') reveal(!next.result.spyWin);
      if (phase === 'scores') chime([62, 69, 74, 77, 81]);
      return;
    }
    if (phase === 'lobby' && next.players.length > prev.players.length) chime([74, 81]);
    if (phase === 'count' && next.ballots.length > prev.ballots.length) {
      play(980, 0, .122, .126, 'noise');
      play(235, .018, .18, .109, 'triangle', 106);
    }
    if (phase === 'talk') {
      if (next.target && next.target !== prev.target) chime([69, 74], 0, .065, .042);
      const reaction = next.reactions.at(-1);
      if (reaction && next.now - reaction.at < 800 && reaction.at - lastReaction >= 180) {
        cue(reaction.emoji);
        lastReaction = reaction.at;
      }
    }
  }

  function tick(seconds, current) {
    if (!active() || !current || seconds === lastTick) return;
    lastTick = seconds;
    if ((current.phase === 'talk' && seconds === 30) || (current.phase==='last' && seconds===10)) chime([69, 69], 0, .21);
    if (current.phase !== 'count' && seconds >= 1 && seconds <= 5) {
      play(seconds < 3 ? 880 : 660, 0, .16, .074);
      play(2200, 0, .095, .062, 'noise');
    }
  }

  function pause() {
    if (!context) return;
    silenceNotes();
    soundtrack = null;
    music.gain.cancelScheduledValues(context.currentTime);
    music.gain.setValueAtTime(0, context.currentTime);
    context.suspend().catch(() => {});
  }
  function toggle() {
    enabled = !enabled;
    try { localStorage.setItem('spy-music', enabled ? 'on' : 'off'); } catch {}
    if (enabled) unlock();
    else pause();
    return enabled;
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
    else if (context) unlock();
  });
  window.fx = { unlock, toggle, get enabled() { return enabled; }, state, tick, cue };
})();
