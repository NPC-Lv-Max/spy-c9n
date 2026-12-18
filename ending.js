'use strict';
(() => {
  const esc = value => String(value).replace(/[&<>"']/g, c =>
    ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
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
    const {x,y,d,w,src} = window.spyCast(p.avatar);
    return `<span class="fin-face"><img alt="" src="${src}" style="width:${100*w/d}%;left:${50-100*x/d}%;top:${53-100*y/d}%"></span>`;
  }

  function actor(p, variant) {
    // Use the standing pose for the full-length finale animations.
    const {x,d,w,h,eyes:y,tilt:turn,src} = window.spyCast(p.avatar, true);
    const placement = `--eyes:${100*x/w}%;--brow:${100*y/h}%;--slant:${turn}deg;--mask:${72*d/w}%`;
    const extra = variant==='suspect'||variant==='caught'
      ? `<i class="fin-mask">${mask}</i>`
      : variant==='fired' ? `<i class="fin-box">${box}</i>`
      : variant==='escaped' ? '<b class="fin-ha">ฮ่า!</b>'
      : variant==='champ' ? `<i class="fin-crown">${crown}</i>` : '';
    return `<div class="fin-actor fin-${variant}" style="${placement}"><img src="${src}" alt="">${extra}</div>`;
  }

  function countdown(caught, result) {
    const knownSpy = caught && result.spies.includes(caught.id);
    const caption = result.guess ? 'สายลับทายถูกไหม?' :
      knownSpy ? 'หมดเวลาทายแล้ว!' : caught ? 'ทีมโหวตถูกคนไหม?' : 'ผลโหวตออกแล้ว!';
    return `<div class="fin-count" aria-hidden="true">
      <div class="fin-spot"></div>
      <div class="fin-scope">
        <svg viewBox="0 0 200 200" fill="none" stroke="currentColor">
          <circle cx="100" cy="100" r="96" stroke-width="3" opacity=".32" pathLength="60" stroke-dasharray=".18 .82"/>
          <circle class="fin-arc" cx="100" cy="100" r="90" stroke-width="2" pathLength="100" stroke-dasharray="100" transform="rotate(-90 100 100)"/>
          <path stroke-width="2" d="M12 100h12m152 0h12M100 12v12m0 152v12"/>
        </svg>
      </div>
      <div class="fin-mystery">${caught ? actor(caught,knownSpy?'identified':'suspect') : '<img src="assets/brand/icon.svg" alt="">'}</div>
      <div class="fin-ticks"><b>3</b><b>2</b><b>1</b></div>
      <div class="fin-who">${caption}</div>
    </div>`;
  }

  function sparkles(){
    // Keep the stage decorations out of the actor list and behind faces.
    return '<div class="fin-sparkles" aria-hidden="true">'+
      [[12,49],[22,22],[28,82],[75,12],[82,68],[91,33]].map(([x,y],i)=>
        `<i style="left:${x}%;top:${y}%;--lag:${(i%3)*.105}s"></i>`
      ).join('')+'</div>';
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
        ${sparkles()}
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
      <div class="fin-scene" aria-hidden="true">${podium}${sparkles()}</div>
      <div class="fin-awards">${s.awards.map(({title,winners},i)=>`
        <div><b>${esc(title)}</b><span><strong>${winners.map(id=>esc(get(id).name)).join(' • ')}</strong></span></div>
      `).join('') || '<p>รอบนี้ยังไม่มีใครได้คะแนน</p>'}</div>`;
  }

  function sheet(s, list, scores) {
    const {gains, roles, spies} = s.result;
    const row = (p,index) => {
      const rank = list.findIndex(other=>other.score===p.score)+1;
      const spy = !scores && spies.includes(p.id);
      const color = scores ? (rank===1?'fin-first':'') : spy ? 'fin-infiltrator' : '';
      return `<div style="--row:${index}" class="fin-row ${color} ${p.id===s.me?'fin-self':''}">
        ${scores ? `<span class="fin-rank">${rank}</span>` : ''}
        ${portrait(p)}
        <b class="fin-name">${esc(p.name)}</b>
        ${scores ? '' : `<span class="fin-role">${esc(roles[p.id])}</span>`}
        <span class="fin-gain ${gains[p.id]?'':'fin-zero'}">+${gains[p.id]}</span>
        ${scores ? `<strong class="fin-total${gains[p.id]?' fin-rise':''}"><span data-before="${p.score-gains[p.id]}">${p.score}</span></strong>` : ''}
      </div>`;
    };
    return `<div class="fin-sheet">
      <div class="fin-head">${scores?'<b>อันดับ</b><span>รอบนี้</span><span>รวม</span>':'<b>ผู้เล่น</b><span>บทบาทลับ</span><span>แต้ม</span>'}</div>
      ${list.map(row).join('')}
    </div>`;
  }

  function controls(s,scores) {
    if (s.me===null && !s.tvHost) return '';
    if (!s.tvHost && s.me!==s.host) return '<div class="fin-wait">รอเจ้าของห้องดำเนินเกมต่อ</div>';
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
      <div class="fin-screen ${tv?'fin-tv':'fin-phone'} ${palette} ${s.tvHost?'fin-admin':''}">
        ${scores?'':countdown(caught,s.result)}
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
