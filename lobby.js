// The room server sends the agreed seating order. Keep DOM nodes across updates
// so a readiness change doesn't replay every character's arrival.
(() => {
  const rooms = new WeakMap();
  const paths = {
    check: 'M4 12l5 5L20 6',
    dots: 'M5 12h.1m6.9 0h.1m6.9 0h.1',
    off: 'M4 4l16 16m-4-5 3-3m-5 5-2 2a5 5 0 0 1-7-7l2-2m3-3 2-2a5 5 0 0 1 7 7',
    profile: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM3 21a9 7 0 1 1 18 0Z',
    seat: 'M5 14V6a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v8M2 10v7h20v-7M6 17v4m12-4v4M6 13h12',
    settings: 'M2 7h5m5 0h10M2 17h10m5 0h5M7 5h5v4H7zM12 15h5v4h-5z',
    start: 'M6 3v18l14-9z',
    expand: 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
    crown: 'M2 6l5 4 5-7 5 7 5-4-3 12H5ZM6 21h12'
  };
  const icon = type => '<svg class="lb-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="' + paths[type] + '"/></svg>';

  function build(root, state) {
    const tv = state.me === null;
    const box = document.createElement('div');
    box.className = tv ? 'lb-room lb-tv' : 'lb-room lb-player';
    root.replaceChildren(box);
    box.innerHTML = `
      <div class="lb-wrap">
        <div class="lb-ticket">
          <span class="lb-code">รหัสห้อง<b></b></span>
          <button class="lb-qr" type="button" aria-label="ขยาย QR สำหรับเข้าห้อง"><img class="qr" alt="QR เข้าห้อง">${icon('expand')}</button>
          <button class="lb-invite" type="button" data-do="copy" aria-live="polite">คัดลอกรหัสห้อง</button>
        </div>
        <div class="lb-main">
          <div class="lb-title">
            <h2>ห้องรอ <span class="lb-count"></span></h2>
            <span class="lb-ready" aria-live="polite"></span>
          </div>
          <div class="lb-crew" role="list" aria-label="ผู้เล่นและที่นั่ง"></div>
          <div class="lb-summary"></div>
        </div>
        <div class="lb-foot">
          <div class="lb-instruction" role="status"></div>
          <div class="lb-actions">
            <button type="button" data-do="profile">${icon('profile')}ตัวละคร</button>
            <button type="button" data-do="seat">${icon('seat')}เลือกที่นั่ง</button>
            <button type="button" data-do="settings">${icon('settings')}ตั้งค่า</button>
          </div>
          <div class="lb-controls">
            <button type="button" data-do="ready"></button>
            <button type="button" data-do="start">${icon('start')}เริ่มเกม</button>
          </div>
        </div>
      </div>
      <dialog class="lb-zoom">
        <b></b>
        <img alt="สแกนเพื่อเข้าห้อง">
        <button type="button">ปิด</button>
      </dialog>`;
    const find = selector => box.querySelector(selector);
    const zoom = find('.lb-zoom');
    const url = '/qr/' + encodeURIComponent(state.code) + '.svg';
    find('.lb-code b').textContent = zoom.querySelector('b').textContent = state.code;
    find('.qr').src = url;
    zoom.querySelector('img').src = url;
    find('.lb-qr').onclick = () => zoom.showModal();
    zoom.onclick = () => zoom.close();
    return {
      box, key: [state.me, state.code].join('/'), crew: find('.lb-crew'), seats: new Map(),
      count: find('.lb-count'), ready: find('.lb-ready'), summary: find('.lb-summary'),
      prompt: find('.lb-instruction'), start: find('[data-do=start]'),
      config: find('[data-do=settings]'), toggle: find('[data-do=ready]')
    };
  }

  function addSeat(id) {
    const node = document.createElement('div');
    node.className = 'lb-seat';
    node.dataset.player = id;
    node.setAttribute('role', 'listitem');
    node.innerHTML = `
      <button type="button" class="lb-cast">
        <span class="lb-chair"></span>
        <span class="lb-run"><span class="lb-step"><img alt="" draggable="false"></span></span>
        <span class="lb-index"></span>
        <span class="lb-sign"></span>
        <span class="lb-desk"></span>
        <span class="lb-nametag">${icon('crown')}<b></b></span>
      </button>`;
    return {
      node, control: node.querySelector('button'), sprite: node.querySelector('img'),
      name: node.querySelector('b'), sign: node.querySelector('.lb-sign'),
      index: node.querySelector('.lb-index')
    };
  }

  function populate(room, state, host) {
    const len = state.players.length;
    const columns = len <= 4 ? Math.max(1,len) : Math.ceil(len / 2);
    const previous = new Map();
    const moving = !matchMedia('(prefers-reduced-motion: reduce)').matches &&
      (len !== room.seats.size || state.players.some((p,i)=>room.crew.children[i]?.dataset.player!==p.id));
    // Measure the whole row before removing a seat changes its layout.
    if (moving) for (const {id} of state.players) {
      const seat = room.seats.get(id);
      if (seat) previous.set(id, seat.node.getBoundingClientRect());
    }
    for (const [id, seat] of room.seats) {
      if (!state.players.some(p => p.id === id)) {
        seat.node.remove();
        room.seats.delete(id);
      }
    }
    for (const id of previous.keys()) room.seats.get(id).motion?.cancel();
    room.crew.style.setProperty('--columns', columns);
    room.crew.classList.toggle('lb-single', len <= 4);
    state.players.forEach((p, i) => {
      let seat = room.seats.get(p.id);
      if (!seat) {
        seat = addSeat(p.id);
        room.seats.set(p.id, seat);
        const column = i % columns;
        seat.node.style.setProperty('--enter', column < columns / 2 ? '-1' : '1');
      }
      const {node, sprite, name, sign, control, index} = seat;
      if (room.crew.children[i] !== node) room.crew.insertBefore(node, room.crew.children[i] || null);
      if (seat.avatar !== p.avatar) {
        seat.avatar = p.avatar;
        const {x:cx,y:cy,d,w,src} = window.spyCast(p.avatar);
        sprite.src = src;
        sprite.style.cssText = `width:${w/d}em;left:${-cx/d}em;top:${-cy/d}em`;
      }
      const self = state.me === p.id;
      const status = !p.online ? 'off' : p.ready ? 'check' : 'dots';
      if (status !== node.dataset.status) {
        node.dataset.status = status;
        sign.innerHTML = icon(status);
      }
      node.classList.toggle('lb-self', self);
      node.classList.toggle('lb-host', state.host === p.id);
      if(name.textContent!==p.name) name.textContent = p.name;
      index.textContent = String(i+1).padStart(2,'0');
      control.title = p.name;
      control.setAttribute('aria-label', [
        p.name, self ? 'คุณ' : '', state.host === p.id ? 'เจ้าของห้อง' : '', 'ที่นั่ง ' + (i+1),
        !p.online ? 'หลุดจากห้อง' : p.ready ? 'พร้อมแล้ว' : 'ยังไม่พร้อม',
        host && !self ? 'แตะเพื่อนำออก' : ''
      ].filter(Boolean).join(' '));
      control.disabled = !host && !self;
      if (self) control.dataset.do = 'profile';
      else if (host) control.dataset.do = 'person:' + p.id;
      else delete control.dataset.do;
    });

    if (!moving) return;
    for (const [id, before] of previous) {
      const node = room.seats.get(id).node;
      const after = node.getBoundingClientRect();
      const dx = before.left - after.left + (before.width - after.width) / 2;
      const dy = before.bottom - after.bottom;
      if (Math.abs(dx) + Math.abs(dy) > 2) {
        room.seats.get(id).motion = node.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:'none'}],
          {duration:230, easing:'cubic-bezier(.2,.7,.2,1)'});
      }
    }
  }

  window.lobby = function lobby(root, state) {
    let room = rooms.get(root);
    if (!room || room.box.parentElement !== root || room.key !== [state.me, state.code].join('/')) {
      room = build(root, state);
      rooms.set(root, room);
    }
    const {me, host, players, settings} = state;
    const isHost = !!state.tvHost || (me !== null && me === host);
    const self = players.find(p => p.id === me);
    const total = players.length;
    const count = players.filter(p => p.ready && p.online).length;
    const canStart = count === total && total >= 4;
    room.box.classList.toggle('lb-admin', isHost);
    room.box.classList.toggle('lb-all', canStart);
    room.count.textContent = total + '/11';
    room.ready.textContent = 'พร้อมแล้ว ' + count + '/' + total;
    const category = {mixed:'ผสม',office:'CodePassion',general:'ทั่วไป',custom:'กำหนดเอง'};
    room.summary.textContent = [
      'สายลับ ' + settings.spies + ' คน',
      settings.minutes + ' นาที',
      settings.rounds ? settings.rounds + ' รอบ' : 'ไม่จำกัดรอบ',
      category[settings.category] + (settings.custom?.length && settings.category !== 'custom' ? ' + เพิ่มเอง' : '')
    ].join('  ·  ');
    room.prompt.textContent = total < 4 ? 'รออีก ' + (4-total) + ' คนเพื่อเริ่มเกม'
      : canStart ? (isHost ? 'ครบทีมแล้ว เริ่มเกมได้เลย!' : 'พร้อมครบทีมแล้ว รอเจ้าของห้องเริ่มเกม')
      : self && !self.ready ? 'กดพร้อมเล่นเมื่อเลือกตัวละครเสร็จ'
      : 'รออีก ' + (total-count) + ' คนกดพร้อมเล่น';
    room.start.hidden = room.config.hidden = !isHost;
    room.start.disabled = !canStart;
    room.box.classList.toggle('lb-empty', total===0);
    room.box.querySelector('h2').firstChild.textContent=state.tvHost?'ทีวี · เจ้าของห้อง ':'ห้องรอ ';
    if(!self){
      for(const action of ['profile','seat','ready'])room.box.querySelector('[data-do="'+action+'"]').hidden=true;
    }
    if (self) {
      room.toggle.setAttribute('aria-pressed', String(self.ready));
      room.toggle.innerHTML = icon('check') + (self.ready ? 'ยกเลิกพร้อม' : 'พร้อมเล่น');
    }
    populate(room, state, isHost);
  };
})();
