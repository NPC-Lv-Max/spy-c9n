'use strict';
// All live screens share the same face crop. Coordinates are in the original PNG.
// Each frame gives face center x/y, portrait diameter, image width/height, eye line and mask tilt.
(() => {
  const frames = [
    [124,103,194,212,490,134,-12], [133,102,207,250,451,99,-10],
    [109,76,151,190,540,83,10], [100,72,153,237,518,71,-6],
    [104,76,165,205,512,81,6], [125,87,178,278,460,89,1],
    [492,228,567,985,1597,315,0], [122,86,174,232,404,96,-2],
    [90,85,149,185,405,105,-2], [74,67,135,188,449,78,-14],
    [177,87,163,393,450,92,-10], [385,211,520,743,2116,275,-2]
  ];
  const seated = {7: [475,285,595,985,1597,362,0]};
  window.spyCast = (avatar, standing = false) => {
    const useSeat = !standing && seated[avatar];
    const [x,y,d,w,h,eyes,tilt] = useSeat || frames[avatar-1];
    const file = avatar === 7 && standing ? '07-standing.png' : String(avatar).padStart(2,'0') + (useSeat ? '-seated' : '') + '.png';
    return {src:'assets/cast/' + file,x,y,d,w,h,eyes,tilt};
  };
})();

// Matching 4 × 3 atlases. Keep the cell fixed when changing gestures.
window.seatedPose = (img, avatar, role = '') => {
  const pose = role || 'listen';
  if (img.dataset.avatar !== String(avatar)) {
    img.dataset.avatar = avatar;
    img.style.left = -100 * ((avatar - 1) % 4) + '%';
    img.style.top = -100 * Math.floor((avatar - 1) / 4) + '%';
  }
  if (img.dataset.pose !== pose) {
    img.dataset.pose = pose;
    img.src = 'assets/poses/' + pose + '.png';
  }
};

// Keep the live role underneath a short reaction. Even if the turn changes
// during the animation, removing the overlay reveals the current role.
(() => {
  const poses = {'😂':'laugh','❤️':'laugh','🍅':'angry','💨':'angry','👀':'sweat','🤨':'sweat','🚨':'shock','🐛':'shock'};
  const active = new Map();
  function clear(frame) {
    const item = active.get(frame);
    if(!item) return;
    clearTimeout(item.timer);
    item.layer.remove();
    active.delete(frame);
  }
  window.clearExpressions = () => {
    for (const frame of active.keys()) clear(frame);
  };
  window.showExpression = (frame, avatar, emoji) => {
    if (!Object.hasOwn(poses,emoji)) return;
    clear(frame);
    const layer=document.createElement('span');
    layer.className='expression';
    layer.setAttribute('aria-hidden','true');
    const img=new Image();
    img.alt='';
    layer.append(img);
    const item={layer,timer:setTimeout(()=>clear(frame),3400)};
    active.set(frame,item);
    const delay=emoji==='🍅' && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 520 : 0;
    window.seatedPose(img,avatar,poses[emoji]);
    Promise.all([img.decode(),new Promise(resolve=>setTimeout(resolve,delay))]).then(()=>{
      if(!frame.isConnected || active.get(frame)!==item)return;
      frame.append(layer);
      clearTimeout(item.timer);
      item.timer=setTimeout(()=>clear(frame),1600);
    }).catch(()=>{if(active.get(frame)===item)clear(frame)});
  };
})();
