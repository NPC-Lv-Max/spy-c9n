'use strict';
(() => {
  // Centers come from cast/atlas.json. The last two values align each mask
  // with the character's gaze rather than the center of their portrait.
  const frames = [
    [124,103,194,212,490,134,-12], [133,102,207,250,451,99,-10],
    [109,76,151,190,540,83,10], [100,72,153,237,518,71,-6],
    [104,76,165,205,512,81,6], [125,87,178,278,460,89,1],
    [180,83,161,267,433,111,20], [122,86,174,232,404,96,-2],
    [90,85,149,185,405,105,-2], [74,67,135,188,449,78,-14],
    [177,87,163,393,450,92,-10]
  ];
  const esc = value => String(value).replace(/[&<>"']/g, c =>
    ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const src = p => 'assets/cast/' + String(p.avatar).padStart(2, '0') + '.png';
  const svg = (art,w=100,h=100) => `<svg viewBox="0 0 ${w} ${h}" fill="none" stroke="#180e21" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${art}</svg>`;
  const mask = svg(`
    <path fill="#281e38" stroke="#fff5cf" d="M4 5Q19 0 50 11Q77 1 96 5L89 32Q79 52 59 40L50 32L40 40Q20 52 11 32Z"/>
    <path fill="#ffedb4" d="M16 15L41 22Q27 37 16 15M84 15L59 22Q73 37 84 15"/>
  `,100,48);
  const box = svg(`
    <path fill="#d09151" d="M7 32H93V83H7Z"/>
    <path fill="#fff4da" d="M11 34L8 10L44 7L49 39"/>
    <path fill="#ff6949" d="M52 29H84L79 48H57Z"/>
    <path fill="#74ce95" d="M67 29Q47 30 47 10Q66 10 67 29Q70 7 90 5Q87 26 67 29Z"/>
    <path fill="#ffc471" d="M7 38H93V83H7ZM7 38L1 51H99L93 38"/>
    <path fill="#fff5ca" d="M39 52H60V69L50 65L39 69Z"/>
    <path d="M15 72H24M19 68V76"/>
  `,100,88);
  const crown = svg(`
    <path fill="#ffbd2f" d="M6 17L31 31L50 6L69 31L94 17L84 62H16Z"/>
    <path fill="#ff793e" d="M16 51H84V63H16Z"/>
    <path fill="#fff" stroke="none" d="M49 18L55 30L49 40L43 30Z"/>
  `,100,70);
  const pin = svg('<path stroke="currentColor" stroke-width="8" d="M50 94Q17 59 17 38A33 33 0 1 1 83 38Q83 59 50 94ZM63 38A13 13 0 1 1 37 38A13 13 0 1 1 63 38"/>');

  function portrait(p) {
    const [x,y,d,w] = frames[p.avatar-1];
    return `<span class="fin-face"><img alt="" src="${src(p)}" style="width:${100*w/d}%;left:${50-100*x/d}%;top:${53-100*y/d}%"></span>`;
  }

  function actor(p, variant) {
    const [x,,d,w,h,y,turn] = frames[p.avatar-1];
    const placement = `--eyes:${100*x/w}%;--brow:${100*y/h}%;--slant:${turn}deg;--mask:${72*d/w}%`;
    const extra = variant==='suspect'||variant==='caught'
      ? `<i class="fin-mask">${mask}</i>`
      : variant==='fired' ? `<i class="fin-box">${box}</i>`
      : variant==='escaped' ? '<b class="fin-ha">ฮ่า!</b>'
      : variant==='champ' ? `<i class="fin-crown">${crown}</i>` : '';
    return `<div class="fin-actor fin-${variant}" style="${placement}"><img src="${src(p)}" alt="">${extra}</div>`;
  }

  function countdown(caught) {
    return `<div class="fin-count" aria-hidden="true">
      <div class="fin-spot"></div>
      <div class="fin-mystery">${caught ? actor(caught,'suspect') : '<img src="assets/brand/icon.svg" alt="">'}</div>
      <div class="fin-ticks"><b>3</b><b>2</b><b>1</b></div>
      <div class="fin-who">${caught ? esc(caught.name)+' คือใคร?' : 'ใครคือสายลับ?'}</div>
    </div>`;
  }

  function reveal(players, r, get, caught) {
    const spies = r.spies.map(get);
    const fired = caught && !r.spies.includes(caught.id);
    const staff = players.filter(p=>!r.spies.includes(p.id));
    const title = r.spyWin ? 'สายลับชนะ!' : 'พนักงานชนะ!';
    return `
      <div class="fin-kicker">${r.spyWin?'SYSTEM BREACHED':'ACCESS DENIED'}</div>
      <h1>${title}</h1>
      <p class="fin-reason">${esc(r.reason)}</p>
      <div class="fin-scene" aria-hidden="true">
        ${fired ? actor(caught,'fired') : ''}
        ${r.spyWin ? '' : actor(staff[0],'cheer')}
        ${spies.map(p=>actor(p,r.spyWin?'escaped':'caught')).join('')}
        ${r.spyWin ? '' : actor(staff[1],'cheer')}
      </div>
      <div class="fin-spies"><img src="assets/brand/icon.svg" alt="">สายลับ <strong>${spies.map(p=>esc(p.name)).join(' • ')}</strong></div>
      ${fired ? `<p class="fin-victim">${esc(caught.name)} โดนโหวตออกทั้งที่เป็นพนักงาน</p>` : ''}
      <div class="fin-place">
        <span>${pin}สถานที่ลับ</span><b class="${r.location.length>25?'fin-long':''}">${esc(r.location)}</b>
        ${r.guess ? `<p>สายลับทายว่า <strong>${esc(r.guess)}</strong></p>` : ''}
      </div>`;
  }

  function honors(s, get, ranked) {
    const first = ranked.filter(p=>p.score===ranked[0].score);
    // A shared podium uses a single trophy when more than three players tie.
    const podium = first.length>3 ? `<div class="fin-trophy">${crown}</div>` : first.map(p=>actor(p,'champ')).join('');
    return `
      <div class="fin-kicker">${s.finished ? 'FINAL SCORES' : 'ROUND '+String(s.round).padStart(2,'0')}</div>
      <h1>${s.finished?'สรุปผลการแข่งขัน':'คะแนนสะสม'}</h1>
      <div class="fin-scene" aria-hidden="true">${podium}</div>
      <div class="fin-awards">${s.awards.map(({title,winners},i)=>`
        <div><b>${esc(title)}</b><span><strong>${winners.map(id=>esc(get(id).name)).join(' • ')}</strong></span></div>
      `).join('') || '<p>รอบนี้ยังไม่มีใครได้คะแนน</p>'}</div>`;
  }

  function sheet(s, list, scores) {
    const {gains, roles, spies} = s.result;
    const row = p => {
      const rank = list.findIndex(other=>other.score===p.score)+1;
      const spy = !scores && spies.includes(p.id);
      const color = scores ? (rank===1?'fin-first':'') : spy ? 'fin-infiltrator' : '';
      return `<div class="fin-row ${color} ${p.id===s.me?'fin-self':''}">
        ${scores ? `<span class="fin-rank">${rank}</span>` : ''}
        ${portrait(p)}
        <b class="fin-name">${esc(p.name)}</b>
        ${scores ? '' : `<span class="fin-role">${esc(roles[p.id])}</span>`}
        <span class="fin-gain ${gains[p.id]?'':'fin-zero'}">+${gains[p.id]}</span>
        ${scores ? `<strong class="fin-total">${p.score}</strong>` : ''}
      </div>`;
    };
    return `<div class="fin-sheet">
      <div class="fin-head">${scores?'<b>อันดับ</b><span>รอบนี้</span><span>รวม</span>':'<b>ผู้เล่น</b><span>บทบาทลับ</span><span>แต้ม</span>'}</div>
      ${list.map(row).join('')}
    </div>`;
  }

  function controls(s,scores) {
    if (s.me===null) return '';
    if (s.me!==s.host) return '<div class="fin-wait">รอเจ้าของห้องดำเนินเกมต่อ</div>';
    const button = (key,label,minor=false) =>
      `<button type="button" class="${minor?'fin-minor':''}" data-finale="${key}" ${key==="reset"?"":'data-do="'+key+'"'}>${label}</button>`;
    return `<div class="fin-action">${!scores ? button('scores','ดูคะแนนสะสม') :
      s.finished ? button('reset','กลับห้องรอ') :
      button('reset','จบเกม',true)+button('next','เล่นรอบต่อไป')}</div>`;
  }

  function confetti() {
    return '<div aria-hidden="true" class="fin-confetti">'+Array.from({length:40},(_,i)=>
      `<i style="left:${i*2.5}%;--start:${(i*71)%125/100}s;--drift:${(i*107)%15-7}em"></i>`).join('')+'</div>';
  }

  window.ending = function ending(root,s,act) {
    const scores = s.phase==='scores', tv = s.me===null;
    const sort = scores ? (a,b)=>b.score-a.score :
      (a,b)=>Number(s.result.spies.includes(b.id))-Number(s.result.spies.includes(a.id));
    const list = [...s.players].sort(sort);
    const get = id => list.find(p=>p.id===id);
    const caught = get(s.result.caught);
    const palette = scores ? 'fin-scores' : s.result.spyWin ? 'fin-spy' : 'fin-staff';
    root.innerHTML = `
      <div class="fin-screen ${tv?'fin-tv':'fin-phone'} ${palette}">
        ${scores?'':countdown(caught)}
        <div class="fin-layout">
          <div class="fin-hero">${scores?honors(s,get,list):reveal(list,s.result,get,caught)}</div>
          ${sheet(s,list,scores)}
          ${controls(s,scores)}
        </div>
        ${!scores||s.finished ? confetti() : ''}
      </div>`;
    root.scrollTop=0;
    root.querySelectorAll('[data-finale]').forEach(button =>
      button.addEventListener('click',event=>{event.stopPropagation();act(button.dataset.finale)}));
  };
})();
