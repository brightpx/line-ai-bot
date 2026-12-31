const fs = require("fs");
const path = require("node:path");
const css = fs.readFileSync(path.join(__dirname, "..", "web", "css", "dashboard.css"), "utf8");
const html = fs.readFileSync(path.join(__dirname, "..", "web", "dashboard.html"), "utf8");
let f = 0;
function has(name, s, inSrc) {
  if (inSrc.includes(s)) console.log(`PASS has: ${name}`);
  else { console.log(`FAIL missing: ${name}`); f++; }
}
// ปฏิทินกะทัดรัด: แคปทั้งเดือนในภาพเดียว + ป้ายสั้นป้ายเดียวต่อข้อมูล (ไม่ซ้ำ)
has("date-number 1.35rem", "font-size: 1.35rem", css);
has("calendar badge 0.8rem", "font-size: 0.8rem", css);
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
has("calendar month label", "calendarMonthLabel", html);
has("off shift green badge", "schedule.category === 'off'", html);
has("calendar legend filters", "legend-filter", html);
has("clash legend filter", "pill-clash", html);
has("holiday badge dark orange distinct from clash red", "bg-holiday", html);
has("clash text readable", "whohome-clash .text-muted", css);
if (f) { console.log(`\nRED: ${f} failed`); process.exit(1); }
console.log("\nGREEN: dashboard compact UI present");
