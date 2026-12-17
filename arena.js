// The TV only receives public talk state. Portrait anchors match assets/cast/atlas.json.
(() => {
  const frames = [
    [124,103,194,212], [133,102,207,250], [109,76,151,190], [100,72,153,237],
    [104,76,165,205], [125,87,178,278], [180,83,161,267], [122,86,174,232],
    [90,85,149,185], [74,67,135,188], [177,87,163,393]
  ];
  const svg = drawing => `<svg viewBox="0 0 64 64" fill="#fff4df" stroke="#191323"
    stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${drawing}</svg>`;
  const glasses = `<path d="M6 27q26-7 52 0l-3 14q-15 7-19-10h-8Q24 48 9 41Z" fill="#a8f8ff"/>
    <path d="M14 35l5-6m23 6 5-6" stroke="white" stroke-width="3"/>`;
  const lens = `<path fill="#ff6538" d="m34 41 16 17q7 3 9-5L40 35Z"/>
    <circle cx="24" cy="24" r="20"/><circle cx="24" cy="24" r="14" fill="#79e3f7"/>
    <path d="M16 23q2-7 7-7" stroke="white"/>`;
  // Each prop follows the assigned avatar even when its player changes seats.
  const props = [
    `<rect x="8" y="10" width="37" height="49" rx="5"/>
     <path d="m14 29 4 4 9-11m-13 19 4 4 5-6" stroke="#fb472c"/>
     <path fill="#ff4634" d="M24 52l4-13L51 9q9-4 9 7L37 46Z"/><path d="m28 39 9 7M46 16l9 7"/>`,
    glasses+`<path d="M44 6Q44 16 34 16Q44 16 44 27Q44 16 55 16Q44 16 44 6Z" fill="#ffcb57" stroke-width="2"/>`,
    `<path fill="none" d="M9 38V29a23 23 0 1 1 46 0v9" stroke-width="8"/>
     <rect x="4" y="28" width="17" height="26" rx="7" fill="#ff793d"/>
     <rect x="43" y="28" width="17" height="26" rx="7" fill="#ff793d"/>`,
    `<rect x="8" y="15" width="32" height="40" transform="rotate(-12 24 35)" fill="#ff9468"/>
     <rect x="22" y="13" width="32" height="40" transform="rotate(14 38 33)" fill="#ffdf6b"/>
     <path d="M31 25l14 4m-16 4 8 2"/><path fill="#fff" d="M11 8h6v7h7v6h-7v7h-6v-7H4v-6h7Z"/>`,
    `<path d="M4 8h56v39H31L18 58V47H4Z" fill="#71ebcf"/><path d="m18 28 10 9 17-17" fill="none" stroke-width="6"/>`,
    `<path d="M13 24h38l-5 35H18Z" fill="#c67c49"/><path d="M14 32h36l-2 15H16Z"/><path d="M33 23l7-17h12" fill="none"/><path d="M10 16h44v8H10Z"/>`,
    lens,
    glasses,
    `<path d="M5 13h54v32H38L24 56V45H5Z"/><path d="M17 29h.5M32 29h.5M47 29h.5" stroke-width="7"/>`,
    `<path d="M29 6h14l-6 34h-9Z" fill="#ffbd35"/><circle cx="31" cy="53" r="6" fill="#ffbd35"/><path d="M9 15l9 10M56 14l-9 10" stroke="#ffe68f"/>`,
    `<rect x="18" y="6" width="28" height="52" rx="6" fill="#7ae1f7" transform="rotate(10 32 32)"/>
     <path d="M35 12h4m-14 39h4M12 12q-10 12-6 22M55 27q7 13-4 23" fill="none"/>`
  ];
  const tomato = `<path fill="#ff381b" d="M32 15C-9 3-4 60 32 58C68 60 73 3 32 15Z"/>
    <path fill="#6bda50" d="M32 14 24 4l-4 6-9-1 10 9-6 8 15-5 9 7-1-9 16-5-12-2 1-7Z" stroke-width="3"/>
    <path d="M13 31q-1 7 4 11" stroke="#ffd6af"/>`;
  const stickers = {
    '🍅': `<path fill="#ff381b" d="M15 25Q2 6 23 16Q33-6 39 14Q64 1 51 24Q68 43 50 42Q56 61 38 52Q30 69 23 48Q-2 63 12 43Q-6 25 15 25Z"/>
      <path d="m22 25 2 2m10 14 1 2m6-21 2-1" stroke="#ffc958"/>`,
    '🤨': lens,
    '😂': `<circle cx="32" cy="32" r="27" fill="#ffcd43"/><path fill="none" d="m15 21 10 5-10 3m34-8-10 5 10 3"/>
      <path d="M16 35h32q-15 29-32 0Z"/><path d="M12 30Q-3 38 5 44Q14 49 12 30ZM52 30Q67 38 59 44Q50 49 52 30Z" fill="#71dcff" stroke-width="2"/>`,
    '💨': `<path d="M2 25Q15 30 53 24Q71 31 52 40H3" fill="#edac6e"/><path d="M33 35h7m-13-5h4" stroke="#c0783e" stroke-width="2"/>`,
    '👀': `<ellipse cx="18" cy="32" rx="14" ry="21"/><ellipse cx="46" cy="32" rx="14" ry="21"/>
      <path stroke-width="12" d="M14 32v4m28-4v4"/>`,
    '❤️': `<path d="M32 57C-27 20 18-11 32 17C50-11 89 20 32 57Z" fill="#ff435a"/><path d="M13 23q0-5 5-6" stroke="white"/>`,
    '🚨': `<path d="M11 48 15 24Q32 4 49 24L53 48Z" fill="#ff3423"/><path d="M23 26l-2 11" stroke="white"/>
      <path d="M7 47H57V57H7Z"/><path d="M32 8V3M10 14l-5-5m49 5 5-5" stroke="#ffce47"/>`,
    '🐛': `<path d="M6 26l11 7M8 49l10-7m40-16-11 7m9 16-10-7M21 7l5 6m17-6-5 6" fill="none"/>
      <circle cx="32" cy="21" r="11" fill="#352539"/><circle cx="32" cy="39" r="19" fill="#ff4836"/>
      <path d="M32 20v37M23 32h1m17 0h1M22 44h1m17 0h1"/>`
  };

  function element(parent, type, className) {
    const node = document.createElement(type);
    node.className = className;
    parent.append(node);
    return node;
  }

  function prepare(root, players, key) {
    root.replaceChildren();
    const set = element(root, 'div', 'ar-stage');
    const rails = element(set, 'div', 'ar-lights');
    const back = element(set, 'div', 'ar-back');
    element(set, 'div', 'ar-table');
    const front = element(set, 'div', 'ar-front');
    const banner = element(set, 'div', 'ar-call');
    banner.setAttribute('aria-live', 'polite');
    const asker = element(banner, 'span', 'ar-from');
    const verb = element(banner, 'span', 'ar-verb');
    const target = element(banner, 'span', 'ar-to');
    const seats = new Map();
    const n = Math.ceil(players.length / 2);
    players.forEach(({avatar, id}, index) => {
      const near = index >= n;
      const count = near ? players.length - n : n;
      const fraction = (near ? index - n : index)/(count - 1);
      const spread = Math.min(near ? 77 : 76, (count-1)*(near ? 37 : 25));
      const x = 50 + (fraction - .5)*spread;
      const curve = (2*fraction-1)**2;
      const y = near ? 76-3*curve : 28+4*curve;
      const slot = element(near ? front : back, 'div', 'ar-slot');
      const tag = element(set, 'div', 'ar-tag');
      const beam = element(rails, 'div', 'ar-beam');
      const fx = element(set, 'div', 'ar-fx');
      const width = near ? 13.7 : 12.3;
      for(const node of [slot,tag,beam,fx]) {
        node.style.left = x+'%';
        node.style.top = y+'%';
        node.style.setProperty('--diam',`min(${width}cqw,${width*2.12}cqh)`);
        node.style.setProperty('--beat',(-index*2.3)+'s');
        node.style.setProperty('--side',x>76 ? -1 : 1);
      }
      tag.style.top = (near ? 92.7 : 52+3*curve)+'%';
      tag.style.maxWidth = Math.min(2*Math.min(x,100-x)-1.4,spread/(count-1)-1,26)+'cqw';
      const [cx,cy,d,w] = frames[avatar-1];
      const actor = element(slot, 'div', 'ar-actor');
      const portrait = element(actor, 'img', 'ar-portrait');
      portrait.src = 'assets/cast/'+String(avatar).padStart(2,'0')+'.png';
      portrait.alt = '';
      portrait.style.cssText = `width:${w/d}em;left:-${cx/d}em;top:-${cy/d}em`;
      const token = element(fx, 'div', 'ar-prop');
      token.innerHTML = svg(props[avatar-1]);
      fx.dataset.avatar = slot.dataset.avatar = avatar;
      seats.set(id,{slot,actor,tag,beam,fx,x,y});
    });
    return {set, key, seats, asker, verb, target, seen:new Set()};
  }

  // Use one short-lived layer per reaction, so overlapping throws do not interrupt one another.
  function react(stage, event) {
    const {from,target,emoji} = event;
    const src = stage.seats.get(from), dest = stage.seats.get(target);
    if(!src || !dest || !Object.hasOwn(stickers,emoji)) return;
    const {actor,fx,x,y} = dest;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const layer = element(fx,'div','ar-reaction');
    layer.innerHTML = svg(stickers[emoji]);
    if(reduced) {
      setTimeout(()=>layer.remove(),1500);
      return;
    }
    const show = (frames,duration=2100,delay=0) => {
      const anim = layer.animate(frames,{duration,delay,easing:'ease-out',fill:'both'});
      anim.onfinish = () => layer.remove();
    };
    const move = (frames,duration,delay=0) => actor.animate(frames,{duration,delay,easing:'ease-out'});
    const pop = 'translate(-50%,-50%)';
    if(emoji==='🍅') {
      const ball = element(stage.set,'div','ar-tomato');
      ball.innerHTML = svg(tomato);
      const flight = ball.animate([
        {left:src.x+'%',top:src.y+'%',transform:'scale(.45)'},
        {left:(src.x+x)/2+'%',top:Math.min(y,src.y)-17+'%',transform:'rotate(180deg) scale(1.15)'},
        {left:x+'%',top:y+'%',transform:'rotate(360deg) scale(.85)'}
      ],{duration:520,easing:'linear',fill:'both'});
      flight.onfinish = () => ball.remove();
      show([
        {opacity:0,transform:pop+' scale(.1)'},{opacity:1,transform:pop+' scale(1.42)',offset:.06},
        {opacity:1,transform:pop+' scale(1.1)',offset:.66},{opacity:0,transform:'translate(-50%,30%)'}
      ],1690,520);
      move([{transform:'rotate(0)'},{transform:'rotate(-11deg)'},{transform:'rotate(5deg)'},{transform:'rotate(0)'}],400,520);
    } else if(emoji==='💨') {
      const side = x>75 ? -1 : 1;
      layer.style.transformOrigin = 'left center';
      const pose = n => `translateY(-36%) scaleX(${n*side})`;
      show([{transform:pose(.05)},{transform:pose(1.65)},{transform:pose(1.5)},{transform:pose(.03)}]);
    } else if(emoji==='🐛' || emoji==='👀') {
      const path = Array.from({length:33},(_,i)=>{
        const a = i*Math.PI/8;
        const turn = emoji==='🐛'? ` rotate(${a+Math.PI/2}rad)` : '';
        return {transform:pop+` translate(${.72*Math.cos(a)}em,${.53*Math.sin(a)}em)`+turn+' scale(.74)', opacity: i===0||i===32 ? 0 : 1};
      });
      show(path,3000);
    } else {
      if(emoji==='😂') actor.animate([{transform:'translateY(0)'},{transform:'translateY(-.06em)'},{transform:'translateY(0)'}],{duration:210,iterations:7});
      if(emoji==='🚨') layer.classList.add('ar-alert');
      if(emoji==='🤨') layer.classList.add('ar-search');
      if(emoji==='❤️') layer.classList.add('ar-heart');
      show([
        {transform:pop+' scale(.15)',opacity:0},
        {transform:'translate(-50%,-112%) scale(1.15)',opacity:1,offset:.2},
        {transform:'translate(-50%,-124%) scale(.95)',opacity:1,offset:.75},
        {transform:'translate(-50%,-155%) scale(.75)',opacity:0},
      ]);
    }
  }

  const stages = new WeakMap();
  window.arena = (root,state) => {
    const key = JSON.stringify([state.code,state.round,state.players.map(p=>[p.id,p.avatar])]);
    let stage = stages.get(root);
    if(stage?.key!==key || stage.set.parentNode!==root) {
      stage = prepare(root,state.players,key);
      stages.set(root,stage);
    }
    const byId = id => state.players.find(p=>p.id===id);
    const active = byId(state.asker);
    const respondent = byId(state.target);
    if (stage.asker.textContent !== active?.name || stage.target.textContent !== (respondent?.name || '')) {
      stage.asker.textContent = active?.name || '';
      stage.target.textContent = respondent?.name || '';
      stage.verb.textContent = respondent ? 'ถาม  →' : 'เลือกคนที่จะถามบนมือถือ';
      stage.verb.parentNode.classList.toggle('ar-small', (active?.name.length||0) + (respondent?.name.length||0)>30);
    }
    for(const p of state.players) {
      const seat = stage.seats.get(p.id);
      const role = p.id===state.asker ? 'ask' : p.id===state.target ? 'answer' : '';
      for(const el of [seat.slot,seat.beam,seat.tag,seat.fx]) {
        if(el.dataset.role!==role) el.dataset.role = role;
      }
      if (seat.tag.textContent !== p.name) {
        seat.tag.textContent = p.name;
        seat.tag.title = p.name;
        seat.tag.classList.toggle('ar-long',p.name.length>10);
      }
      seat.tag.classList.toggle('ar-away', !p.online);
      seat.slot.classList.toggle('ar-away', !p.online);
    }
    const events = state.reactions || [];
    const recent = new Set();
    for(const event of events) {
      const ref = event.from + ':' + event.at;
      if(!stage.seen.has(ref) && state.now-event.at<4000) react(stage,event);
      recent.add(ref);
    }
    stage.seen = recent;
  };
})();
