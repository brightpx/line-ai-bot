const fs = require("fs");
const path = require("path");
const src = fs.readFileSync(path.join(__dirname, "..", "web", "dashboard.html"), "utf8");
let f = 0;
function has(name, s) {
  if (src.includes(s)) console.log(`PASS has: ${name}`);
  else { console.log(`FAIL missing: ${name}`); f++; }
}
// ปุ่มเปิด popup
has("multi-day open button", "multiShiftBtn");
has("caregiver open button", "cgHolidayBtn");
// popup เพิ่มเวรหลายวันแบบรายวันทั้งเดือน
has("multi-day modal", "multiShiftModal");
has("month picker", "multiShiftMonth");
has("day grid container", "multiDayGrid");
has("per-day shift select", "multi-day-shift");
// logic: โหลดตารางเดือนมาเติม + บันทึกเฉพาะวันที่เปลี่ยน + ลบวันที่เว้นว่าง
has("loads month schedule", "/api/schedule?year=");
has("saves changed days", "/api/admin/schedule");
has("deletes cleared days", "DELETE");
has("caregiver modal", "cgHolidayModal");
has("caregiver date", "cgHolidayDate");
has("caregiver desc", "cgHolidayDesc");
has("caregiver posts holiday endpoint", "/api/admin/caregiver-holidays");
has("caregiver sends holiday_date", "holiday_date");
if (f) { console.log(`\nRED: ${f} failed`); process.exit(1); }
console.log("\nGREEN: month-grid popups present");
