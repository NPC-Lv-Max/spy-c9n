'use strict';

// HTTP adapter for the same events and acknowledgements consumed by play.js.
// A seat belongs to one tab here. play.js restores it on "connect".
window.io = function () {
  const handlers = new Map();
  const entering = new Set(['create', 'createTV', 'join', 'tv', 'resume']);
  let connected = false, seat = null, generation = 0;
  let timer, pollController, retry = 750, connecting = false;
  let queue = Promise.resolve(), pending = 0;

  function emit(event, data) {
    for (const fn of handlers.get(event) || []) fn(data);
  }

  async function post(type, data, timeout, controller = new AbortController()) {
    const active = type === 'poll' || type === 'act' || type === 'leave';
    const code = active ? seat?.code : data.code;
    const token = active ? seat?.token : data.token;
    const rev = active ? seat?.rev : undefined;
    const limit = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch('/api', {
        method: 'POST', credentials: 'omit', cache: 'no-store', redirect: 'error',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({type, data, code, token, rev}),
        signal: controller.signal,
      });
      if (response.status >= 500) throw Error('Game server unavailable');
      const reply = await response.json();
      if (typeof reply?.ok !== 'boolean') throw Error('Invalid response');
      return reply;
    } finally {
      clearTimeout(limit);
    }
  }

  function cancelPoll() {
    clearTimeout(timer);
    // Invalidate even if the response has already reached the browser.
    const old = pollController;
    pollController = null;
    old?.abort();
  }

  // Refresh on a room change or deadline, with periodic presence checks.
  // An unavailable WebSocket always falls back to the original HTTP loop.
  let channel, reconnect, urgent = false, retrySocket = 2000;
  function stopUpdates() {
    clearTimeout(reconnect);
    const ws = channel;
    channel = null;
    urgent = false;
    retrySocket = 2000;
    ws?.close();
  }
  function updates() {
    if (!window.spyPush || !seat || channel || !window.WebSocket) return;
    const url = new URL('/updates/' + seat.code, location.href);
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    let ws;
    try { ws = new WebSocket(url); } catch { return; }
    channel = ws;
    const refreshNow = () => { urgent = true; schedule(0); };
    ws.onopen = () => {
      if (channel !== ws) return;
      retrySocket = 2000;
      refreshNow(); // cover changes between entry and the upgrade
    };
    ws.onmessage = event => {
      if (channel === ws && Number(event.data) > (seat.rev || 0)) refreshNow();
    };
    ws.onclose = () => {
      if (channel !== ws) return;
      channel = null;
      reconnect = setTimeout(updates, retrySocket);
      retrySocket = Math.min(60000, retrySocket * 2);
      schedule(300);
    };
  }
  function interval() {
    if (urgent) return 0;
    if (document.hidden) return 4500;
    if (seat.counting) return 300;
    if (channel?.readyState !== 1) return 900;
    return Math.max(150, Math.min(8000, seat.due - Date.now() + 60));
  }

  function disconnect() {
    stopUpdates();
    cancelPoll();
    seat = null;
    generation++;
    const wasConnected = connected;
    connected = false;
    emit(wasConnected ? 'disconnect' : 'connect_error');
    timer = setTimeout(connect, retry);
    retry = Math.min(10000, retry * 2);
  }

  async function connect() {
    if (connected || connecting) return;
    connecting = true;
    clearTimeout(timer);
    try {
      const reply = await post('hello', {}, 7500);
      if (!reply.ok || !reply.questKey) throw Error('Missing server key');
      connected = true;
      retry = 750;
      emit('questKey', reply.questKey);
      emit('connect');
    } catch {
      disconnect();
    } finally {
      connecting = false;
    }
  }

  function update(reply) {
    if (reply.removed) {
      stopUpdates();
      seat = null;
      generation++;
      emit('removed', reply.error || 'ห้องนี้ปิดแล้ว');
      return;
    }
    if (!seat) return;
    if (reply.rev != null) seat.rev = reply.rev;
    if (reply.state) {
      const { deadline, paused, now } = reply.state;
      seat.due = deadline && !paused ? Date.now() + deadline - now : Infinity;
      seat.counting = reply.state.phase === 'count' && !reply.state.paused;
      emit('state', reply.state);
    }
  }

  function schedule(delay) {
    if (!connected || !seat || pending || pollController) return;
    clearTimeout(timer);
    timer = setTimeout(poll, delay ?? interval());
  }

  async function poll() {
    urgent = false;
    const controller = pollController = new AbortController();
    const start = performance.now();
    try {
      const reply = await post('poll', {}, 7500, controller);
      if (controller !== pollController) return;
      if (!reply.ok && !reply.removed) throw Error('Poll failed');
      update(reply);
    } catch {
      if (controller === pollController) disconnect();
    } finally {
      if (controller === pollController) {
        pollController = null;
        if (seat) schedule(Math.max(60, interval() - (performance.now() - start)));
      }
    }
  }

  // Mutations run in click order, never overlap reads, and never retry. If a
  // response gets lost, resume obtains the authoritative state from the server.
  function command(type, data, timeout) {
    const current = generation;
    cancelPoll();
    pending++;
    const run = async () => {
      if (!connected || generation !== current)
        return {ok:false, error:'การเชื่อมต่อเปลี่ยนไป กรุณาลองอีกครั้ง'};
      if (entering.has(type) && seat) return {ok:false, error:'อยู่ในห้องแล้ว'};
      let reply;
      try {
        reply = await post(type, data, timeout);
      } catch (error) {
        disconnect();
        throw error;
      }
      if (reply.ok && entering.has(type)) {
        const spectator = type === 'tv' && !reply.state?.tvHost;
        reply.token = spectator ? null : reply.token ?? data.token;
        seat = {code:reply.code, token:reply.token, due:Infinity};
        updates();
        generation++;
      } else if (reply.ok && type === 'leave') {
        stopUpdates();
        seat = null;
        generation++;
      }
      update(reply);
      return reply;
    };
    const result = queue.then(run).finally(() => {
      pending--;
      schedule();
    });
    queue = result.catch(() => {});
    return result;
  }

  const refresh = () => connected ? schedule(0) : connect();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh();
  });
  window.addEventListener('online', refresh);
  window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
  queueMicrotask(connect);
  return {
    get connected() { return connected; },
    on(event, handler) {
      if (!handlers.has(event)) handlers.set(event, []);
      handlers.get(event).push(handler);
      return this;
    },
    timeout(ms) {
      return {emitWithAck: (type, data = {}) => command(type, data, ms)};
    },
  };
};
window.spyOnline = true;
