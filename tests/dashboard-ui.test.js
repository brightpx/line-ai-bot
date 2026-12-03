const fs = require("fs");
const path = require("node:path");
const css = fs.readFileSync(path.join(__dirname, "..", "web", "css", "dashboard.css"), "utf8");
const html = fs.readFileSync(path.join(__dirname, "..", "web", "dashboard.html"), "utf8");
let f = 0;
function has(name, s, inSrc) {
  if (inSrc.includes(s)) console.log(`PASS has: ${name}`);
  else { console.log(`FAIL missing: ${name}`); f++; }
}
// ปฏิทินตัวใหญ่ขึ้น (desktop)
has("date-number 2rem", "font-size: 2rem", css);
has("calendar badge 0.9rem", "font-size: 0.9rem", css);
// ลิสต์ใครอยู่บ้านสั้นลง: โชว์เฉพาะวันสำคัญ + ปุ่มขยาย
has("who-home toggle", "whoHomeToggle", html);
has("who-home collapsed box", "whoHomeRest", html);
// ตารางเวรกระชับ: หน้าน้อยลง + ซ่อนคอลัมน์บันทึกเมื่อบนมือถือ
has("schedule page size 7", "schedulePageSize = 7", html);
has("hide created-at on mobile", "schedule-created", css);
has("clash vivid red bg", "whohome-clash", css);
has("routine now highlight", "routine-now", html);
has("mobile badge wrap", "overflow-wrap: anywhere", css);
has("alert vivid red bg", "whohome-alert", html);
has("clash text readable", "whohome-clash .text-muted", css);
if (f) { console.log(`\nRED: ${f} failed`); process.exit(1); }
console.log("\nGREEN: dashboard compact UI present");
