'use strict';
// Against wrangler dev by default. Exercise both the notification channel
// and a client behind a proxy which blocks WebSockets.
const {chromium} = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const base = new URL(process.env.ONLINE_URL || 'http://127.0.0.1:3387').origin;
const button=(p,key)=>p.locator('[data-do="'+key+'"]:visible').first().click();
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

async function run(){
  const browser=await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || (fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),
  });
  let polls=0;
  const errors=[],revisions=[],joined=[];
  try{
    async function page(tv,fallback=false){
      const p=await browser.newPage({viewport:tv?{width:1440,height:810}:{width:390,height:844},isMobile:!tv,hasTouch:!tv});
      if(fallback)await p.addInitScript(()=>{window.WebSocket=undefined});
      p.setDefaultTimeout(12000);
      p.on('pageerror',err=>errors.push(err.message));
      p.on('response',res=>{if(res.status()>=400)errors.push([res.status(),new URL(res.url()).pathname.split('/')[1]])});
      if(tv){
        p.on('request',req=>{if(req.method()==='POST'&&req.postDataJSON().type==='poll')polls++});
        p.on('websocket',ws=>ws.on('framereceived',({payload})=>revisions.push(payload)));
      }
      return p;
    }
    const tv=await page(true);
    await tv.goto(base);
    await tv.locator('[data-home=tv]').click();
    await button(tv,'createTV');
    await tv.waitForURL(/tv=[A-Z0-9]{6}/);
    joined.push(tv);
    const code=new URL(tv.url()).searchParams.get('tv');
    await tv.locator('.lb-admin .lb-qr').waitFor();
    await tv.context().grantPermissions(['clipboard-read','clipboard-write']);
    await button(tv,'options');
    await button(tv,'link');
    await tv.getByText('✓ คัดลอกแล้ว').waitFor();
    const invite=await tv.evaluate(()=>navigator.clipboard.readText());
    assert.equal(invite,base+'/?room='+code);
    await button(tv,'close');
    for(const n of [1,2]){
      const p=await page(false,n===2);
      await p.goto(invite);
      await p.locator('#profileForm input[name=name]').fill('ทดสอบ'+n);
      await p.locator('#profileForm label.pick:has(input[value="'+n+'"])').click();
      await p.locator('#profileForm button:not([type=button])').click();
      await p.locator('.lb-seat').first().waitFor();
      joined.push(p);
      await button(p,'ready');
      await tv.locator('.lb-seat [aria-label*="ทดสอบ'+n+'"][aria-label*="พร้อมแล้ว"]').waitFor();
    }
    await joined[2].locator('.lb-seat [aria-label*="ทดสอบ1"][aria-label*="พร้อมแล้ว"]').waitFor();
    assert.ok(revisions.length>=2 && revisions.every(x=>/^\d+$/.test(x)),'Expected revision numbers only');
    await sleep(600);
    const before=polls;
    await sleep(10000);
    assert.ok(polls-before>=1&&polls-before<=2,'Unexpected number of idle polls: '+(polls-before));
    console.log('PASS TV, link without token, WebSocket and HTTP fallback, idle TV polls in 10s:',polls-before);
    await joined[1].reload();
    await joined[1].locator('.lb-seat').nth(1).waitFor();
    await button(joined[1],'ready');
    await joined[2].locator('.lb-seat [aria-label*="ทดสอบ1"][aria-label*="ยังไม่พร้อม"]').waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS reload and propagation after restoring a seat');
  } finally {
    for(const p of joined.reverse()){
      try{
        if(!await p.locator('#popup[open]').count())await button(p,'options');
        await button(p,'leave');
        await p.waitForURL(base+'/',{timeout:5000});
      }catch{ console.warn('One temporary seat could not be released'); }
    }
    await browser.close();
  }
}
run().catch(err=>{console.error(err.message.slice(0,250));process.exitCode=1});
