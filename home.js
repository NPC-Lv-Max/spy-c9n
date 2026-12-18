(() => {
  const menus = [
    ['create', 'สร้างห้อง', `
      <g transform="rotate(-9 24 24)">
        <path fill="#ffcb5c" d="M4 11h14l5 5h20v26H4z"/>
        <path fill="#fff4d5" d="M8 4h20l7 7v26H8z"/>
        <path fill="#ffc971" d="M28 4v8h7"/>
        <path d="M14 13h8m-8 6h13"/>
        <path fill="#ffcd63" d="M2 21h39l3 21H6z"/>
        <path fill="#ffac3a" stroke="none" d="M7 34q10 4 34-5l1 11H8z"/>
        <circle fill="#1a172a" cx="33" cy="31" r="11"/>
        <path stroke="#fff7dd" stroke-width="4" d="M33 25v12m-6-6h12"/>
      </g>`],
    ['join', 'เข้าร่วมห้อง', `
      <path fill="#443758" d="M12 6h25v35H12z"/>
      <path fill="#ff7e40" d="m23 11 17-7v39l-17-5z"/>
      <path fill="#ffb446" stroke="none" d="m25 12 13-5v22l-13 7z"/>
      <path d="M29 25v2M6 42h16"/>
      <path fill="#6fe1cd" d="M2 20h9v-6l10 10-10 10v-6H2z"/>`],
    ['tv', 'เปิดโหมดทีวี', `
      <rect x="3" y="6" width="42" height="30" rx="6" fill="#fff4de"/>
      <rect x="8" y="11" width="32" height="20" rx="3" fill="#6edace"/>
      <path stroke="#d7fff3" d="m13 22 7-7m-4 11 5-5"/>
      <path stroke="#fff3d8" d="M23 37v4m-9 1h20"/>`],
    ['rules', 'วิธีเล่น', `
      <path fill="#ff7836" d="M2 10h44v31q-12-2-22 3-10-5-22-3z"/>
      <path fill="#fff0d0" d="M5 6q10-3 19 3 9-6 19-3v29q-12-2-19 4-7-6-19-4z"/>
      <path d="M24 9v30m-13-24 7 1m-7 5 7 1m-7 5 4 .6m14-11 8-1m-8 7 8-1"/>
      <path fill="#ff6d40" d="M32 5h6v9l-3-2-3 3z"/>`]
  ];
  function menu([key, title, icon]) {
    return `<button type="button" class="home-key home-${key}" data-home="${key}">
      <svg class="home-symbol" viewBox="0 0 48 48" fill="none" stroke="#181323"
         stroke-width="3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${icon}</svg>
      <span>${title}</span>
      ${key==='join'||key==='create'?'<svg class="home-chevron" viewBox="0 0 16 20" aria-hidden="true"><path d="m4 4 7 6-7 6" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>':''}
    </button>`;
  }

  // Each effect is anchored to the 1672 × 941 illustration, including after rotation.
  function office() {
    const shine = [[295,676],[126,361],[475,568],[1030,764],[1535,155],[551,511],[166,478],[1318,775],[1106,568]];
    const lights = [[465,280],[511,311],[654,310],[718,280],[810,317],[1016,318],[1069,261],[1161,279],[1280,287],[1116,330],[425,350]];
    return `<div class="home-art" aria-hidden="true">
      <img src="assets/scenes/night.png" width="1672" height="941" fetchpriority="high" alt="">
      <svg viewBox="0 0 1672 941" fill="none" stroke-linecap="round" stroke-linejoin="round">
        <defs>
          <radialGradient id="home-light">
            <stop stop-color="#ffe994"/><stop offset="1" stop-color="#ff7135" stop-opacity="0"/>
          </radialGradient>
          <radialGradient id="home-screen">
            <stop stop-color="#b1f6ff"/><stop offset="1" stop-color="#7dcbff" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <g class="home-radiance" fill="url(#home-light)">
          <ellipse cx="230" cy="126" rx="144" ry="102"/>
          <ellipse cx="1435" cy="126" rx="144" ry="102"/>
          <circle cx="113" cy="370" r="72"/>
        </g>
        ${lights.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="2" fill="#ffcf83" class="home-glint" style="animation-delay:-${(i*1.281).toFixed(2)}s"/>`).join('')}
        <path class="home-neon" d="M1550 195Q1575 199 1576 178M1526 220Q1515 282 1576 247"
          stroke="#ffc37e" stroke-width="3" pathLength="100"/>
        <g stroke="#fff5c6" stroke-width="3" class="home-sleep">
          <path d="m1050 377 7-4-4 9 7-4"/>
          <path d="m1059 362 12-5-7 14 12-5"/>
          <path d="m1074 346 15-6-8 17 14-5"/>
        </g>
        <g stroke="#ffebc8" class="home-steam">
          <path stroke-width="3" d="M1511 421C1513 401 1556 402 1534 389S1556 373 1530 357S1534 339 1538 332" pathLength="100"/>
          <path stroke-width="4" d="M1283 754C1264 724 1303 738 1285 714S1303 690 1285 662" pathLength="100"/>
          <path stroke-width="3" d="M612 511C611 497 627 492 615 484S604 466 615 452" pathLength="100"/>
        </g>
        <g fill="url(#home-screen)" class="home-monitors">
          <ellipse cx="697" cy="461" rx="78" ry="65"/>
          <ellipse cx="821" cy="704" rx="82" ry="33"/>
          <ellipse cx="538" cy="699" rx="72" ry="48"/>
          <ellipse cx="1110" cy="677" rx="76" ry="49"/>
        </g>
        <g class="home-code" stroke-width="5">
          <path d="M801 737h16m-16 14h34m-34 14h14m-14 14h28" stroke="#f78468"/>
          <path d="M827 737h38m-20 14h22m-42 14h31m-17 14h15" stroke="#68e8db"/>
          <path d="M875 737h21m-17 14h19m-31 14h11" stroke="#ffd866"/>
          <path stroke="#fff3db" d="M866 774v11"/>
        </g>
        <g class="home-debug" transform="translate(764 351) rotate(-8)">
          <g class="home-fix">
            <path fill="#19182a" stroke="#fff4dc" stroke-width="3.5" d="M0-29Q0-37 8-37H78Q86-37 86-29V8Q86 16 78 16H24L8 29L10 16Q0 16 0 8Z"/>
            <g class="home-bug" stroke="#ff805d" stroke-width="4">
              <path d="M38-19l-6-6m16 6 6-6M33-13l-7-4m7 11h-8m10 7-8 5m26-19 7-4M53-6h8m-10 7 8 5"/>
              <rect x="34" y="-19" width="18" height="24" rx="9"/>
              <path d="M34-10h18m-9 1V5"/>
            </g>
            <path class="home-success" d="m29-10 10 10 18-20" stroke="#76fcd1" stroke-width="8"/>
          </g>
        </g>
        <g class="home-call" stroke="#ffe187" stroke-width="5">
          <path d="M1530 584q19 7 9 28"/><path d="M1540 570q29 12 17 44"/>
        </g>
        ${shine.map(([x,y],i)=>`<g transform="translate(${x} ${y})"><path class="home-star" fill="#fffcd5" style="animation-delay:-${(i*2.34).toFixed(2)}s" d="M-2-2 0-15 2-2 12 0 2 2 0 15-2 2-12 0Z"/></g>`).join('')}
      </svg>
    </div>`;
  }

  window.renderHome = function renderHome(root, onAction) {
    root.innerHTML = `
      <section class="home-stage" aria-label="SPY.C9N">
        ${office()}
        <div class="home-studio">
          <svg viewBox="0 0 36 28" fill="none" stroke="#ff6735" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="m10 7-7 7 7 7M26 7l7 7-7 7M21 3l-6 22"/>
          </svg>
          CodePassion
        </div>
        <div class="home-title">
          <h1><img src="assets/brand/logo.svg" width="720" height="180" alt="SPY.C9N"></h1>
          <p>ใครคือสายลับในทีมเรา?</p>
        </div>
        <nav class="home-menu" aria-label="เมนูหลัก">${menus.map(menu).join('')}</nav>
      </section>`;
    root.querySelectorAll('button[data-home]').forEach(button => {
      button.addEventListener('click', () => onAction(button.dataset.home));
    });
  };
})();
