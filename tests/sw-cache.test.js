const fs = require("fs");
const path = require("node:path");
const sw = fs.readFileSync(path.join(__dirname, "..", "web", "sw.js"), "utf8");
const html = fs.readFileSync(path.join(__dirname, "..", "web", "dashboard.html"), "utf8");
let f = 0;
function has(name, s, src) {
  if (src.includes(s)) console.log(`PASS has: ${name}`);
  else { console.log(`FAIL missing: ${name}`); f++; }
}
// ต้องเปลี่ยน cache version เมื่อ shell เปลี่ยน ไม่งั้นผู้ใช้เห็นหน้าเก่าตลอด
has("cache bumped to v10", "shift-shell-v10", sw);
// หน้า HTML ต้อง network-first (ได้ของใหม่เสมอ) แล้ว fallback cache ตอน offline
has("navigation network-first", 'request.mode === "navigate"', sw);
has("offline fallback", "caches.match(event.request)", sw);
// dashboard ตรวจ service worker ใหม่ทุกครั้งที่เปิด
has("sw update check", "registration.update()", html);
// หัวการ์ดไม่ล้นบนมือถือ
has("header wraps", "flex-shrink-0 flex-wrap", html);
if (f) { console.log(`\nRED: ${f} failed`); process.exit(1); }
console.log("\nGREEN: SW update strategy fixed");
