'use strict';

// Proofs are issued by this server only. Profile updates send just the proof
// needed for the selected reward. Other players see the item, never the proof.
window.createWardrobe = ({ read, write }) => {
  const items = [
    ['', 'ชุดเดิม', ''],
    ['star', 'เหรียญดาว', 'เล่นจบ 1 รอบ'],
    ['champ', 'ชุดแชมป์', 'ชนะ 1 รอบ'],
    ['detective', 'หมวกนักสืบ', 'เป็นคนทั่วไปและโหวตถูกสายลับในบัตรตัดสิน'],
  ];
  let key,
    grants = {},
    recent = [];
  const icon = (id) =>
    id
      ? `<img alt="" src="assets/outfits/${id}.svg">`
      : '<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2.8" aria-hidden="true"><circle cx="18" cy="18" r="14"/><path d="m8 8 20 20"/></svg>';

  function load(server, badge) {
    const next = 'spy-style-' + server;
    if (key === next) return;
    key = next;
    grants = {
      star: badge,
      champ: read(key + '-champ'),
      detective: read(key + '-detective'),
    };
    recent = [];
  }
  function reward(state) {
    if (!state.me || !state.result) {
      recent = [];
      return;
    }
    grant(state, true);
  }
  function grant(state, announce = false) {
    const earned = { star: state.seabus, ...state.unlocks };
    for (const [id] of items) {
      if (!id || !earned[id] || grants[id]) continue;
      grants[id] = earned[id];
      if (announce) recent.push(id);
      if (id !== 'star') write(key + '-' + id, earned[id]);
    }
  }
  function options(me) {
    const selected = me?.accessory ?? read(key);
    const active = grants[selected] ? selected : '';
    return `<details class="wardrobe">
      <summary>แต่งตัว <span>ปลดล็อก ${Object.values(grants).filter(Boolean).length}/3</span></summary>
      <div class="wardrobe-stage">
        <div class="wardrobe-preview"></div>
        <div class="wardrobe-current"></div>
      </div>
      <div class="wardrobe-grid">${items
        .map(([id, title, quest]) => {
          const locked = id && !grants[id];
          return `<label><input type="radio" name="accessory" value="${id}" ${active === id ? 'checked' : ''} ${locked ? 'disabled' : ''}>
          ${icon(id)}<span><b>${title}</b><small>${locked ? quest : id ? 'ปลดล็อกแล้ว' : 'ไม่ใส่ของแต่งตัว'}</small></span>
          <i aria-hidden="true"></i></label>`;
        })
        .join('')}</div>
    </details>`;
  }
  function preview(form) {
    const panel = form.querySelector('.wardrobe');
    const frame = panel.querySelector('.wardrobe-preview');
    const render = () => {
      if (!panel.open) return;
      const chosen = form.elements.avatar.value;
      const active = form.elements.accessory.value;
      const avatar = Number(
        chosen || form.querySelector('input[name=avatar]:enabled')?.value || 1,
      );
      const img = frame.firstElementChild || frame.appendChild(new Image());
      img.alt = 'ตัวอย่างชุด';
      window.seatedPose(img, avatar);
      frame.dataset.accessory = active;
      panel.querySelector('.wardrobe-current').textContent = chosen
        ? items.find(([id]) => id === active)[1]
        : 'เลือกตัวละครด้านบนเพื่อลองชุด';
    };
    panel.addEventListener('toggle', () => {
      render();
      if (panel.open) panel.scrollIntoView({ block: 'nearest' });
    });
    form.addEventListener('change', render);
  }
  function notice() {
    return `<div class="new-gear">${recent.map(icon).join('')}<span><b>ได้ของแต่งตัวใหม่!</b>
      ${items
        .filter(([id]) => recent.includes(id))
        .map(([, title]) => title)
        .join(' · ')}
      <small>เลือกใส่ได้ในห้องรอที่ “ตัวละคร”</small></span></div>`;
  }
  return {
    load,
    grant,
    reward,
    preview,
    options,
    notice,
    get recent() {
      return recent;
    },
    save: (id) => write(key, id),
    dress(payload, id) {
      if (!id || !grants[id]) return;
      payload.accessory = id;
      if (id !== 'star') payload.proof = grants[id];
    },
  };
};
