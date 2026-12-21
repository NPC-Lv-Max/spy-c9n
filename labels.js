'use strict';

(() => {
  // Keep Thai base letters, vowels and tones in one shaping run. In Kanit the
  // short ascender of ป is hard to distinguish under a stacked vowel and tone.
  const stacked = /[ปฝฟ][ัิีึื][่้๊๋]/u;
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c =>
    ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  function label(value) {
    const text = escape(value);
    return stacked.test(text) ? '<bdi class="thai-stack">' + text + '</bdi>' : text;
  }
  // Never change the original answer or send the search spelling to the server.
  const searchKey = value => value.trim().toLowerCase().replace(/[่้๊๋]/gu, '');
  window.gameLabels = { escape, label, searchKey, stacked };
})();
