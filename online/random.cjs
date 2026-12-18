// Web Crypto equivalents of the two node:crypto methods used by game.cjs.
exports.randomUUID = () => crypto.randomUUID();
exports.randomInt = (max) => {
  const limit = 2 ** 32 - (2 ** 32 % max);
  const n = new Uint32Array(1);
  do { crypto.getRandomValues(n); } while (n[0] >= limit);
  return n[0] % max;
};
