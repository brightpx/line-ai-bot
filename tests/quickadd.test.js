const fs = require("fs");
const path = require("path");
const src = fs.readFileSync(path.join(__dirname, "..", "web", "dashboard.html"), "utf8");
let f = 0;
function has(name, s) {
  if (src.includes(s)) console.log(`PASS has: ${name}`);
  else { console.log(`FAIL missing: ${name}`); f++; }
}
// ปุ่มเปิด popup (ไม่เกะกะ — เป็นปุ่มเล็กข้างการ์ดบันทึกเวรด่วน)
has("multi-day open button", "multiShiftBtn");
has("caregiver open button", "cgHolidayBtn");
// popup เพิ่มเวรหลายวัน (ซ่อนอยู่จนกว่ากดปุ่ม)
has("multi-day modal", "multiShiftModal");
has("multi start date", "multiStartDate");
has("multi end date", "multiEndDate");
has("multi shift select", "multiShiftCode");
// popup เพิ่มวันหยุดพี่เลี้ยง
has("caregiver modal", "cgHolidayModal");
has("caregiver date", "cgHolidayDate");
has("caregiver desc", "cgHolidayDesc");
// logic: วนยิงรายวัน + endpoint ถูกต้อง
has("multi-day loop posts schedule", "/api/admin/schedule");
has("caregiver posts holiday endpoint", "/api/admin/caregiver-holidays");
has("caregiver sends holiday_date", "holiday_date");
if (f) { console.log(`\nRED: ${f} failed`); process.exit(1); }
console.log("\nGREEN: quick-add popups present");
