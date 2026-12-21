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
  const medals = {
    stealth: svg(`
      <path fill="#b8ffeb" d="M16 36 9 21l20 4 8-17 12 17 17-14 2 17 23-4-8 19"/>
      <path fill="#3f3454" d="M5 33q24-7 45 4 24-12 45-4l-6 29q-12 30-39 8-28 22-39-8Z"/>
      <path fill="#80ffda" d="M19 46 42 53Q22 70 19 46M81 46 58 53Q78 70 81 46"/>
      <path stroke="#fff7d5" d="M80 74v17m-8-9h16"/> `),
    suspect: svg(`
      <path fill="#ff7d54" d="M57 62 68 51l25 25q4 11-11 16Z"/>
      <circle cx="41" cy="40" r="33" fill="#ffc461"/><circle cx="41" cy="40" r="25" fill="#fff5ca"/>
      <path stroke-width="7" d="M32 33c0-14 26-11 18 1-2 4-9 3-9 11m0 10v.5"/>
      <path stroke="#fff7d5" d="M85 7v15m-7-7h14"/> `),
    tomato: svg(`
      <path fill="#ff6847" d="M50 26C-5 9-8 98 50 89c56 8 57-79 0-63Z"/>
      <path fill="#6ce5a1" d="M49 23 40 8l12-2 3 16q11-11 23-6L65 28 80 39l-24-4-9 11-5-13-24 3 16-10-9-11q13-1 24 8Z"/>
      <path d="m27 55 9 4-9 4m45-8-9 4 9 4M43 65q7 10 14 0"/>
      <path stroke="#fff3c5" stroke-width="6" d="M17 53q0-6 6-10"/> `)
  };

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
    const title = r.spyWin ? 'สายลับชนะ!' : 'คนทั่วไปชนะ!';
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
      ${fired ? `<p class="fin-victim">${esc(caught.name)} โดนโหวตออกทั้งที่เป็นคนทั่วไป</p>` : ''}
      <div class="fin-place">
        <span>${pin}สถานที่ลับ</span><b class="${r.location.length>25?'fin-long':''}">${esc(r.location)}</b>
        ${r.guess ? `<p>สายลับทายว่า <strong>${esc(r.guess)}</strong></p>` : ''}
      </div>`;
  }

  function awards(s, get) {
    const names = winners => winners.map(id=>esc(get(id).name)).join(' • ');
    const overall = `<div class="fin-awards">${s.awards.map(({title,winners})=>`
      <div><b>${esc(title)}</b><span><strong>${names(winners)}</strong></span></div>
    `).join('') || '<p>รอบนี้ยังไม่มีใครได้คะแนน</p>'}</div>`;
    const round = (s.roundAwards || []).filter(a=>Object.hasOwn(medals,a.kind) && a.winners.length && (a.value>0 || a.kind==='stealth'));
    if (!round.length) return overall;
    return `<section class="fin-honors" aria-label="รางวัล">
      <div class="fin-switch" role="group" aria-label="เลือกรางวัล">
        <button type="button" data-award="round" aria-pressed="true">รางวัลรอบนี้</button>
        <button type="button" data-award="total" aria-pressed="false">รางวัลสะสม</button>
      </div>
      <div class="fin-round-awards">${round.map(({kind,title,winners,value})=>`
        <div class="fin-round-card" data-kind="${kind}">
          ${medals[kind]}
          <b>${esc(title)}</b>
          <i>${esc(value)} ${kind==='tomato'?'ลูก':'โหวต'}</i>
          <span><strong>${names(winners)}</strong></span>
        </div>`).join('')}
      </div>
      <div class="fin-overall" hidden>${overall}</div>
    </section>`;
  }

  function wireAwards(panel) {
    const buttons = [...panel.querySelectorAll('[data-award]')];
    const select = button => {
      const round = button.dataset.award==='round';
      panel.querySelector('.fin-round-awards').hidden = !round;
      panel.querySelector('.fin-overall').hidden = round;
      for (const b of buttons) b.setAttribute('aria-pressed', String(b===button));
    };
    for (const button of buttons) {
      button.addEventListener('click', () => {
        panel.classList.add('fin-manual');
        select(button);
      });
      // The TV progress bar is also the timer. No background timer survives a phase change.
      button.addEventListener('animationend', event => {
        if (event.animationName==='fin-rotate-awards' && !panel.classList.contains('fin-manual')) {
          select(buttons.find(b=>b!==button));
        }
      });
    }
  }

  function honors(s, get, ranked) {
    const first = ranked.filter(p=>p.score===ranked[0].score);
    // A shared podium uses a single trophy when more than three players tie.
    const podium = first.length>3 ? `<div class="fin-trophy">${crown}</div>` : first.map(p=>actor(p,'champ')).join('');
    return `
      <div class="fin-kicker">${s.finished ? 'FINAL SCORES' : 'ROUND '+String(s.round).padStart(2,'0')}</div>
      <h1>${s.finished?'สรุปผลการแข่งขัน':'คะแนนสะสม'}</h1>
      <div class="fin-scene" aria-hidden="true">${podium}${sparkles()}</div>
      ${awards(s,get)}`;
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
    if (!s.tvHost && s.me!==s.host) return '<div class="fin-wait"><button class="btn" data-do="ranking">ดูคะแนนสะสม</button> รอเจ้าของห้องดำเนินเกมต่อ</div>';
    const button = (key,label,minor=false) =>
      `<button type="button" class="${minor?'fin-minor':''}" data-finale="${key}" ${key==="reset"?"":'data-do="'+key+'"'}>${label}</button>`;
    return `<div class="fin-action">${!scores ? button('scores','ดูคะแนนสะสม',!s.finished)+(s.finished?'':button('next','เล่นรอบ '+(s.round+1)+' ต่อเลย')) :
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
    const awardPanel = root.querySelector('.fin-honors');
    if (awardPanel) wireAwards(awardPanel);
    root.querySelectorAll('[data-finale]').forEach(button =>
      button.addEventListener('click',event=>{event.stopPropagation();act(button.dataset.finale)}));
  };
})();
