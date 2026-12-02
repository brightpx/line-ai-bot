// tests/combined.test.js — combined who-home + เตือนแม่มีเวรแต่พี่เลี้ยงหยุดค่ะ
// รันด้วย: node tests/combined.test.js (node ล้วน ไม่ใช้ framework ค่ะ)
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

function extractFunction(src, name) {
  const marker = `function ${name}(`;
  const start = src.indexOf(marker);
  assert.ok(start !== -1, `ไม่พบฟังก์ชัน ${name} ใน server/index.js ค่ะ`);
  let i = src.indexOf("{", start);
  assert.ok(i !== -1, `ฟังก์ชัน ${name} ไม่มีตัวเนื้อ ค่ะ`);
  let depth = 0;
  let quote = null;
  let inLineComment = false;
  let inBlockComment = false;
  for (; i < src.length; i++) {
    const ch = src[i];
    const next = src[i + 1];
    if (inLineComment) {
      if (ch === "\n") inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === "*" && next === "/") { inBlockComment = false; i++; }
      continue;
    }
    if (quote) {
      if (ch === "\\") { i++; continue; }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === "/" && next === "/") { inLineComment = true; i++; continue; }
    if (ch === "/" && next === "*") { inBlockComment = true; i++; continue; }
    if (ch === "'" || ch === '"' || ch === "`") { quote = ch; continue; }
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error(`วงเล็บของฟังก์ชัน ${name} ไม่ครบคู่ค่ะ`);
}

const serverSrc = fs.readFileSync(
  path.join(__dirname, "..", "server", "index.js"),
  "utf8"
);
const buildCombined = new Function(
  `${extractFunction(serverSrc, "buildCombined")}\nreturn buildCombined;`
)();

let passed = 0;
function check(cond, name) {
  assert.ok(cond, `${name} ไม่ผ่านค่ะ`);
  passed++;
  console.log(`ok - ${name} ค่ะ`);
}

// เคสอันตราย: แม่มีเวร + พี่เลี้ยงหยุด -> conflicts มีวันนั้น (เตือนแดง)
{
  const schedule = [
    { date: "2026-12-01", shift: "หยุด", category: "off" },
    { date: "2026-12-02", shift: "8:00-16:00", category: "shift_8_16" },
  ];
  const holidays = [{ date: "2026-12-02", description: "แนนนี่ลา" }];
  const { combined, conflicts } = buildCombined(schedule, holidays);
  check(Array.isArray(combined) && combined.length === 2, "แม่มีเวร+พี่เลี้ยงหยุด: combined มี 2 วัน");
  check(Array.isArray(conflicts) && conflicts.length === 1 && conflicts[0] === "2026-12-02", "แม่มีเวร+พี่เลี้ยงหยุด: conflicts มีวันนั้น");
  check(combined[1].caregiverOff === true, "แม่มีเวร+พี่เลี้ยงหยุด: caregiverOff เป็นจริง");
  check(typeof combined[1].home === "string" && combined[1].home.includes("ไม่มีคนดู"), "แม่มีเวร+พี่เลี้ยงหยุด: home เตือนไม่มีคนดู");
}

// เคสไม่เป็นไร: แม่หยุด + พี่เลี้ยงหยุดพร้อมกัน -> ไม่เตือน (แม่ดูเองได้)
{
  const schedule = [
    { date: "2026-12-01", shift: "หยุด", category: "off" },
    { date: "2026-12-02", shift: "8:00-16:00", category: "shift_8_16" },
  ];
  const holidays = [{ date: "2026-12-01", description: "แนนนี่ลา" }];
  const { combined, conflicts } = buildCombined(schedule, holidays);
  check(conflicts.length === 0, "แม่หยุด+พี่เลี้ยงหยุด: ไม่เตือน");
  check(combined[0].home.includes("แม่อยู่"), "แม่หยุด+พี่เลี้ยงหยุด: แม่อยู่ (แม่ดูเองได้)");
}

// เคสวันปกติ home มีเวรแม่ + แนนนี่อยู่
{
  const schedule = [{ date: "2026-12-02", shift: "8:00-16:00", category: "shift_8_16" }];
  const { combined, conflicts } = buildCombined(schedule, []);
  check(conflicts.length === 0, "วันปกติ: conflicts ว่าง");
  check(combined[0].home.includes("8:00-16:00"), "วันปกติ: home มีเวรแม่");
  check(combined[0].home.includes("แนนนี่อยู่"), "วันปกติ: home มีแนนนี่อยู่");
}

// เคสแม่หยุดฝ่ายเดียว -> ไม่เตือน
{
  const schedule = [{ date: "2026-12-05", shift: "หยุด", category: "off" }];
  const { combined, conflicts } = buildCombined(schedule, []);
  check(conflicts.length === 0, "แม่หยุดฝ่ายเดียว: ไม่เตือน");
  check(combined[0].caregiverOff === false, "แม่หยุดฝ่ายเดียว: caregiverOff เป็นเท็จ");
  check(combined[0].home.includes("แม่อยู่"), "แม่หยุดฝ่ายเดียว: home บอกแม่อยู่");
}

console.log(`ผ่านทั้งหมด ${passed} ข้อค่ะ`);
