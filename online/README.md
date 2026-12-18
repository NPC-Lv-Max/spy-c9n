# SPY.C9N บนอินเทอร์เน็ต

[เปิดเกมออนไลน์](https://spy-c9n.dnanan234.workers.dev) · [คู่มือผู้เล่น](../README.md)

## เว็บหลักบน Cloudflare

เกมใช้ Workers Static Assets สำหรับหน้าเว็บ ภาพ ฟอนต์และเสียง เก็บห้องใน D1 ภูมิภาค APAC ใช้ Durable Object แบบ SQLite ชื่อ RoomUpdates แยกตามห้องเพื่อแจ้งเลขรุ่นข้อมูลผ่าน WebSocket โดยไม่ส่งการ์ดหรือชื่อทางช่องนี้ ผู้เล่นดึงสถานะเฉพาะตนผ่าน HTTPS เมื่อมีการเปลี่ยนแปลง และตรวจซ้ำทุกประมาณ 8 วินาทีขณะห้องนิ่ง หาก WebSocket ใช้ไม่ได้จะตรวจทุก 0.9 วินาที ช่วงนับคะแนนตรวจทุก 0.3 วินาที

ดูโควต้าปัจจุบันของ [Workers](https://developers.cloudflare.com/workers/platform/pricing/), [D1](https://developers.cloudflare.com/d1/platform/pricing/) และ [Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/) โควต้ารวมการใช้บริการอื่นของบัญชีด้วย

### ทดสอบในเครื่องด้วย Node.js 24

เปิดเทอร์มินัลในโฟลเดอร์หลัก ติดตั้ง Chromium สำหรับ Playwright หากยังไม่มี แล้วรัน

```sh
npm ci
npm ci --prefix online
npm test
npm run build:cf --prefix online
cd online
npx wrangler d1 migrations apply DB --local --config ../dist/cloudflare/wrangler.json
npx wrangler dev --local --port 3387 --config ../dist/cloudflare/wrangler.json
```

เปิดอีกเทอร์มินัลในโฟลเดอร์หลักแล้วรัน `ONLINE_URL=http://127.0.0.1:3387 node scripts/check-online.cjs` และ `node scripts/check-cloudflare.cjs` สำหรับการทดสอบจอทีวี มือถือ WebSocket และโหมดสำรอง

### อัปเดตเว็บหลักจากโฟลเดอร์ online

ใช้บัญชีเจ้าของเกมและฐานข้อมูลเดิม `spy-c9n` เพื่อรักษาสิทธิ์ของผู้เล่น ตั้งตัวแปรสภาพแวดล้อม `C9N_D1_ID` เป็น UUID ของฐานข้อมูลจาก `npx wrangler d1 list` ก่อนสั่ง build ค่าศูนย์ทั้งหมดใช้ทดสอบเฉพาะในเครื่องเท่านั้น ตรวจชื่อ Worker และบัญชีก่อนเผยแพร่

```sh
npx wrangler login
npx wrangler whoami
npx wrangler d1 list
# ตั้งค่า C9N_D1_ID ในเทอร์มินัลก่อนขั้นตอนถัดไป
npm run build:cf
npx wrangler deploy --dry-run --config ../dist/cloudflare/wrangler.json
npx wrangler d1 migrations apply DB --remote --config ../dist/cloudflare/wrangler.json
npx wrangler deploy --config ../dist/cloudflare/wrangler.json
```

ตรวจ `/health` และทดสอบผ่าน URL ที่ได้รับ เก็บไฟล์ `dist/` และ `.wrangler/` ไว้นอก Git เสมอ การ push โค้ดขึ้น GitHub ไม่ได้เผยแพร่ไป Cloudflare อัตโนมัติ

## ระบบร่วมและเว็บสำรองบน Sites

- ตัวเกมใช้ `game.cjs`, `content.cjs` และ `profile.cjs` ชุดเดียวกับเซิร์ฟเวอร์ LAN
- `build.cjs` สร้าง Cloudflare Worker แบบ ES module จาก `worker.mjs` รวม HTML, CSS และ JavaScript ที่ระบุในหน้าเกม แทนที่ Socket.IO ด้วย `transport.js` เฉพาะตอนสร้างเวอร์ชันออนไลน์
- เฉพาะเว็บสำรอง รูป เสียง และฟอนต์อ่านจากไฟล์ใน GitHub รุ่น v0.6.0 ผ่าน Worker ที่ตรึง commit ไว้ หากจะเปลี่ยนภาพให้ตรวจไฟล์และอัปเดตค่า `source` ก่อนเผยแพร่
- `api.cjs` จัดการคำขอผ่าน HTTPS เก็บสถานะใน Cloudflare D1 ชื่อ binding `DB` เฉพาะคำขอที่ยังตรงกับเลขรุ่นข้อมูลล่าสุดจึงเขียนได้ หากมีคนกดพร้อมกัน ระบบจะอ่านข้อมูลใหม่และตรวจสิทธิ์อีกครั้งก่อนบันทึก
- `room.cjs` ดูแลสถานะผู้เล่นและเปลี่ยนโฮสต์ หากขาดการติดต่อราว 18 วินาทีจะแสดงออฟไลน์ หลังราว 33 วินาทีจะโอนสิทธิ์ให้ผู้เล่นที่ยังออนไลน์ ที่นั่งในห้องรอจะหมดอายุหลัง 2 นาที
- เว็บสำรองตรวจการเปลี่ยนแปลงราวทุก 0.9 วินาที ช่วงเปิดบัตรโหวตตรวจเร็วขึ้น เมื่อซ่อนแท็บจะช้าลง เวลาและการเปลี่ยนขั้นตอนยึดฝั่งเซิร์ฟเวอร์ซึ่งตรวจเมื่อมีคำขอเข้ามา จึงอาจเห็นผลโหวตต่างกันเล็กน้อยตามความเร็วเครือข่าย

## ทดสอบและสร้างไฟล์

ใช้ Node.js 24 ที่โฟลเดอร์หลักของเกม

```sh
npm ci
npm ci --prefix online
npm test
node scripts/test-worker.cjs
npm run build --prefix online
```

`scripts/test-worker.cjs` ทดสอบ API กับ SQLite ในหน่วยความจำ ใช้ผู้เล่นจำลอง 11 คน ทีวีเจ้าของห้องและจอผู้ชม ส่วน `ONLINE_URL=https://your-game.example node scripts/check-online.cjs` ทดสอบ HTTPS กับเซิร์ฟเวอร์ที่ระบุโดยสร้างห้องทดสอบจริงชั่วคราว ใช้เฉพาะกับเซิร์ฟเวอร์ที่มีสิทธิ์ทดสอบ

## เผยแพร่เว็บสำรองบน Sites

ระบบ LAN เปิดด้วย `npm start` ได้เหมือนเดิม การอัปเดต GitHub กับการเผยแพร่เว็บไซต์เป็นคนละขั้นตอน ใช้โปรเจกต์ Sites เดิมและเก็บค่า `project_id` ในไฟล์ของโปรเจกต์นั้น ตั้งค่า `d1` เป็น `DB` สร้าง Worker ใหม่ แล้วจัดแพ็กเกจให้มี `.openai/hosting.json`, `dist/server/index.js` และ `drizzle/` ที่รากของไฟล์บีบอัด ใช้ไฟล์ SQL และ journal จาก `dist/drizzle/` เพิ่ม migration ใหม่ต่อท้ายเมื่อเปลี่ยนโครงสร้างฐานข้อมูล เก็บกุญแจเดิมใน `game_config` เพื่อรักษาสิทธิ์ของผู้เล่น

## ข้อมูลและความเป็นส่วนตัว

ผู้ที่รู้รหัสห้องสามารถเปิดจอผู้ชมหรือเข้าห้องรอได้ ให้ใช้ชื่อเล่นและส่งรหัสเฉพาะในกลุ่มเพื่อน สถานะผู้เล่นและบทบาทอยู่ในฐานข้อมูลของเกม แต่ละที่นั่งได้รับเฉพาะผลจาก `game.view` ของตัวเอง เก็บค่าแฮชของโทเคนที่นั่งฝั่งเซิร์ฟเวอร์ โทเคนตัวจริงอยู่ในเบราว์เซอร์ ลิงก์เชิญและ QR มีเพียงรหัสห้อง สมุดส่วนตัวเก็บในแท็บเดิม

ห้องที่หมดอายุเข้าไม่ได้หลังไม่มีการอัปเดต 3 ชั่วโมง ระบบล้างรายการหมดอายุเมื่อมีการสร้างห้องครั้งถัดไป ใช้การจำกัดคำขอสร้างและเข้าห้องตามช่วงเวลา เก็บค่าแฮชจากที่อยู่เครือข่ายและช่วงเวลาไว้ชั่วคราว ไม่ควรใช้รหัสห้องเป็นรหัสผ่านสำหรับข้อมูลสำคัญ
