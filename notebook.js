'use strict';
// Private marks stay in this browser tab. The only input from the room is public turn order.
window.createNotebook = ({ popup, modal, face, esc, ico, clock }) => {
  const key = 'spy-c9n-notebook';
  let state,
    scope,
    marks = new Map(),
    tab;
  const canEdit = () => ['talk', 'vote', 'tie'].includes(state.phase);
  const visible = () => popup.open && popup.classList.contains('notebook');
  const labels = { suspect: 'สงสัย', trust: 'ไว้ใจ' };

  function restore() {
    marks.clear();
    try {
      const saved = JSON.parse(sessionStorage.getItem(key));
      if (!scope || saved?.scope !== scope) {
        sessionStorage.removeItem(key);
        return;
      }
      for (const [id, value] of saved.marks) {
        if (
          Object.hasOwn(labels, value) &&
          state.players.some((p) => p.id === id && id !== state.me)
        )
          marks.set(id, value);
      }
    } catch {
      /* Storage may be disabled. In-memory marks still work. */
    }
  }

  function sync(next) {
    const before = state;
    state = next;
    const newScope =
      next?.me && next.round
        ? [next.code, next.me, next.roundId || next.round].join('/')
        : '';
    if (newScope !== scope) {
      scope = newScope;
      restore();
    }
    if (!visible() || !state?.me) return;
    if (
      before?.turnCount !== state.turnCount ||
      before?.target !== state.target ||
      before?.asker !== state.asker
    ) {
      updateProgress();
      if (tab === 'history') drawList();
    }
  }

  const named = (id) => {
    const p = state.players.find((p) => p.id === id);
    return p
      ? face(p.avatar) +
          '<b>' +
          esc(p.name) +
          (id === state.me ? ' (คุณ)' : '') +
          '</b>'
      : '';
  };

  function showHistory() {
    const turns = state.turns || [],
      total = state.turnCount || 0;
    const pair = (index, from, target) => `<li><em>${index}</em>
      <span>${named(from)}</span>${ico('go')}<span>${named(target)}</span></li>`;
    const active = state.phase === 'talk' && state.target;
    return `<p class="nb-help">ผู้ถาม → ผู้ตอบ · ล่าสุดอยู่บนสุด</p>
      <ol class="nb-history">
      ${active ? pair('ตอนนี้', state.asker, state.target) : ''}
      ${turns
        .slice()
        .reverse()
        .map(({ from, target }, i) => pair('#' + (total - i), from, target))
        .join('')}
      </ol>
      ${!turns.length && !active ? '<p class="nb-empty">ยังไม่มีคู่ถามตอบในรอบนี้</p>' : ''}
      ${total > turns.length ? '<p class="nb-help">แสดง 100 คำถามล่าสุด</p>' : ''}`;
  }

  function showMarks() {
    const result = state.result;
    const players = state.players.filter((p) => p.id !== state.me);
    const row = (p) => {
      const choice = marks.get(p.id);
      const title = `<span>${named(p.id)}</span>`;
      if (result)
        return `<li>${title}<b class="nb-choice" data-mark="${choice || ''}">${labels[choice] || '—'}</b>
        <b class="nb-role">${result.spies.includes(p.id) ? 'สายลับ' : 'คนทั่วไป'}</b></li>`;
      return `<li>${title}${Object.entries(labels)
        .map(
          ([value, label]) =>
            `<button type="button" data-do="mark:${p.id}:${value}" data-mark="${value}" aria-label="${label} ${esc(p.name)}"
        aria-pressed="${choice === value}">${ico(value === 'trust' ? 'check' : 'scan')}${label}</button>`,
        )
        .join('')}</li>`;
    };
    const caption = result
      ? 'เทียบที่คุณจดไว้กับผลเฉลย · ไม่มีผลต่อคะแนน'
      : 'เห็นเฉพาะคุณ · แตะซ้ำเพื่อลบ · ไม่มีผลต่อโหวต';
    return `<p class="nb-help">${caption}</p><ul class="nb-marks">${players.map(row).join('')}</ul>`;
  }

  function updateProgress() {
    popup.querySelector('.nb-progress').textContent =
      'จบแล้ว ' +
      (state.turnCount || 0) +
      ' คำถาม  ·  ตอบแล้ว ' +
      (state.respondents?.length || 0) +
      '/' +
      state.players.length +
      ' คน';
  }

  function drawList() {
    popup.querySelector('.nb-list').innerHTML =
      tab === 'history' ? showHistory() : showMarks();
  }

  function switchTab(next) {
    tab = next;
    for (const node of popup.querySelectorAll('.nb-tabs button'))
      node.setAttribute(
        'aria-pressed',
        String(node.dataset.do === 'book:' + tab),
      );
    drawList();
    popup.scrollTop = 0;
  }

  function open(next = 'marks') {
    if (!state?.me || (!canEdit() && !state.result)) return;
    if (!visible()) {
      modal(
        'สมุดนักสืบ' + (state.deadline ? ' <span class="time"></span>' : ''),
        `<div class="nb-tools"><div class="nb-progress"></div><div class="nb-tabs">
        <button type="button" data-do="book:marks">${ico('book')}บันทึกของฉัน</button>
        <button type="button" data-do="book:history">${ico('clock')}ประวัติถามตอบ</button></div></div>
        <div class="nb-list"></div>`,
        'notebook',
      );
      clock();
      updateProgress();
    }
    switchTab(next);
  }

  function mark(id, value, button) {
    if (
      !visible() ||
      !canEdit() ||
      id === state.me ||
      !Object.hasOwn(labels, value)
    )
      return;
    if (marks.get(id) === value) marks.delete(id);
    else marks.set(id, value);
    for (const b of button.parentElement.querySelectorAll('button'))
      b.setAttribute('aria-pressed', String(marks.get(id) === b.dataset.mark));
    try {
      sessionStorage.setItem(key, JSON.stringify({ scope, marks: [...marks] }));
    } catch {}
  }

  return { sync, open, mark };
};
