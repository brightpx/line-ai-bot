// tests/combined.test.js — combined who-home + conflict warning ค่ะ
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

// เคสชนกัน 1 วัน -> conflicts มีวันนั้น
{
  const schedule = [
    { date: "2026-12-01", shift: "หยุด", category: "off" },
    { date: "2026-12-02", shift: "8:00-16:00", category: "shift_8_16" },
  ];
  const holidays = [{ date: "2026-12-01", description: "แนนนี่ลา" }];
  const { combined, conflicts } = buildCombined(schedule, holidays);
  check(Array.isArray(combined) && combined.length === 2, "ชนกัน: combined มี 2 วัน");
  check(Array.isArray(conflicts) && conflicts.length === 1 && conflicts[0] === "2026-12-01", "ชนกัน: conflicts มีวันชน");
  check(combined[0].caregiverOff === true, "ชนกัน: caregiverOff เป็นจริง");
  check(typeof combined[0].home === "string" && combined[0].home.includes("วันนี้แม่หยุดแต่พี่เลี้ยงก็หยุด"), "ชนกัน: home มีข้อความชนกัน");
}

// เคสไม่ชน -> conflicts ว่าง
{
  const schedule = [
    { date: "2026-12-01", shift: "หยุด", category: "off" },
    { date: "2026-12-02", shift: "8:00-16:00", category: "shift_8_16" },
  ];
  const holidays = [{ date: "2026-12-03", description: "แนนนี่ลา" }];
  const { combined, conflicts } = buildCombined(schedule, holidays);
  check(conflicts.length === 0, "ไม่ชน: conflicts ว่าง");
  check(combined[0].home.includes("แม่อยู่") || combined[0].home.includes("อยู่"), "ไม่ชน: แม่หยุด = แม่อยู่");
}

// เคสวันปกติ home มีเวรแม่ + แนนนี่อยู่
{
  const schedule = [{ date: "2026-12-02", shift: "8:00-16:00", category: "shift_8_16" }];
  const { combined, conflicts } = buildCombined(schedule, []);
  check(conflicts.length === 0, "วันปกติ: conflicts ว่าง");
  check(combined[0].home.includes("8:00-16:00"), "วันปกติ: home มีเวรแม่");
  check(combined[0].home.includes("แนนนี่อยู่"), "วันปกติ: home มีแนนนี่อยู่");
}

// เคสแม่มีเวร + แนนนี่หยุด -> ไม่ใช่ conflicts แต่ home บอกมาไม่ได้
{
  const schedule = [{ date: "2026-12-05", shift: "8:00-16:00", category: "shift_8_16" }];
  const holidays = [{ date: "2026-12-05", description: "แนนนี่ลา" }];
  const { combined, conflicts } = buildCombined(schedule, holidays);
  check(conflicts.length === 0, "แนนนี่หยุดฝ่ายเดียว: ไม่ใช่ conflicts");
  check(combined[0].caregiverOff === true, "แนนนี่หยุดฝ่ายเดียว: caregiverOff เป็นจริง");
  check(combined[0].home.includes("มาไม่ได้") || combined[0].home.includes("ไม่อยู่"), "แนนนี่หยุดฝ่ายเดียว: home บอกมาไม่ได้/ไม่อยู่");
}

console.log(`ผ่านทั้งหมด ${passed} ข้อค่ะ`);
