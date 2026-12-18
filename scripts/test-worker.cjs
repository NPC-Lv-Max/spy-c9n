'use strict';

// Offline integration check: node scripts/test-worker.cjs (Node 22.13+ or 24).
// The LAN game still supports Node 20, which has no built-in SQLite.
const { isBuiltin } = require('node:module');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

function d1(sqlite) {
  const changes = sqlite.prepare('SELECT total_changes() AS n');
  function prepare(sql, params = []) {
    const statement = sqlite.prepare(sql);
    function execute() {
      const before = changes.get().n;
      const results = statement.all(...params);
      return {
        success: true,
        results,
        meta: { changes: changes.get().n - before },
      };
    }
    return {
      bind: (...values) => prepare(sql, values),
      async first(column) {
        const row = statement.get(...params);
        return (column === undefined ? row : row?.[column]) ?? null;
      },
      async run() { return execute(); },
      async all() { return execute(); },
      execute,
    };
  }

  return {
    prepare,
    async batch(statements) {
      // A D1 batch is atomic. Do not yield between statements to other requests.
      sqlite.exec('BEGIN');
      try {
        const results = statements.map(statement => statement.execute());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

function run() {
  const { DatabaseSync } = require('node:sqlite');
  const sqlite = new DatabaseSync(':memory:');
  process.once('exit', () => sqlite.close());
  sqlite.exec(readFileSync(join(__dirname, '../online/drizzle/0000_rooms.sql'), 'utf8'));
  const DB = d1(sqlite);

  // Ignore a real deployment URL in the caller's environment. The whole
  // scenario, including cleanup, has no network fallback or listening port.
  const origin = 'https://offline.invalid';
  process.env.ONLINE_URL = origin;
  globalThis.fetch = async (url, options) => {
    if (String(url) !== origin + '/api' || options?.method !== 'POST') {
      throw new Error('Offline test blocked an unexpected request');
    }
    const result = await handle(JSON.parse(options.body), DB, '192.0.2.1');
    return Response.json(result);
  };
  const { handle } = require('../online/api.cjs');
  require('./check-online.cjs');
}

if (isBuiltin('node:sqlite')) {
  run();
} else if (process.env.NODE_TEST_CONTEXT) {
  require('node:test').test.skip('Worker integration requires node:sqlite', () => {});
} else {
  throw new Error('Use Node 22.13+ or 24 to run the offline Worker integration test');
}
