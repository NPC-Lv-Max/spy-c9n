// Worker with static assets. Sockets carry only a revision number. The
// authenticated HTTPS API remains the sole source of private player state.
import { DurableObject } from 'cloudflare:workers';
import worker, { api } from './worker.mjs';

export class RoomUpdates extends DurableObject {
  async fetch(request) {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket')
      return new Response(null, { status: 426 });
    if (this.ctx.getWebSockets().length >= 48)
      return new Response(null, { status: 429 });
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }
  notify(rev) {
    for (const ws of this.ctx.getWebSockets()) {
      try { ws.send(String(rev)); } catch { /* a tab just closed */ }
    }
  }
  webSocketMessage(ws) {
    ws.close(1008, 'Receive only');
  }
  webSocketClose(ws, code) {
    if (ws.readyState < 2) ws.close(code === 1000 ? 1000 : 1001);
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api') {
      return api(request, env.DB, url, (code, rev) => {
        // Failure to signal can never undo a committed turn. The client
        // also checks periodically for missed updates.
        ctx.waitUntil(env.UPDATES.getByName(code).notify(rev).catch(() => {}));
      });
    }
    const route = /^\/updates\/([A-Z0-9]{6})$/.exec(url.pathname);
    if (route) {
      if (request.headers.get('Origin') !== url.origin)
        return new Response(null, {status:403});
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket')
        return new Response(null, {status:426});
      return env.UPDATES.getByName(route[1]).fetch(request);
    }
    if (url.pathname === '/health' || url.pathname.startsWith('/qr/'))
      return worker.fetch(request, env);
    return new Response('Not found', {status:404});
  },
};
