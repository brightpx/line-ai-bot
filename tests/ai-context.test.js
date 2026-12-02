// tests/ai-context.test.js — AI schedule token diet + ตารางโค้ดรหัสเวรค่ะ
// รันด้วย: node tests/ai-context.test.js (node ล้วน ไม่ใช้ framework ค่ะ)
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// โหลด buildScheduleContext จาก server/index.js (ไม่ได้ export)
// โดยตัดซอร์สเฉพาะฟังก์ชัน แล้วประเมินผลค่ะ (กัน require ทั้งไฟล์แล้วเซิร์ฟเวอร์รัน)
function extractFunction(src, name) {
  const marker = `function ${name}(`;
  const start = src.indexOf(marker);
  assert.ok(start !== -1, `ไม่พบฟังก์ชัน ${name} ใน server/index.js ค่ะ`);
  let i = src.indexOf("{", start);
  assert.ok(i !== -1, `ฟังก์ชัน ${name} ไม่มีตัวเนื้อ ค่ะ`);
  let depth = 0;
  let quote = null; // "'", '"', "`"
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
const buildScheduleContext = new Function(
  `${extractFunction(serverSrc, "buildScheduleContext")}\nreturn buildScheduleContext;`
)();

const aiSrc = fs.readFileSync(
  path.join(__dirname, "..", "server", "ai.js"),
  "utf8"
);

let passed = 0;
function check(cond, name) {
  assert.ok(cond, `${name} ไม่ผ่านค่ะ`);
  passed++;
  console.log(`ok - ${name} ค่ะ`);
}

// สร้างแถวจำลอง n แถว เริ่มจากวันที่กำหนด (บวกวันแบบปฏิทินล้วน ไม่พึ่ง timezone ค่ะ)
function makeRows(y, m, d, n) {
  const dim = (yy, mm) =>
    mm === 2 ? ((yy % 4 === 0 && yy % 100 !== 0) || yy % 400 === 0 ? 29 : 28)
    : [4, 6, 9, 11].includes(mm) ? 30 : 31;
  const p2 = (v) => String(v).padStart(2, "0");
  const rows = [];
  let yy = y, mm = m, dd = d;
  for (let i = 0; i < n; i++) {
    rows.push({ work_date: `${yy}-${p2(mm)}-${p2(dd)}`, shift: i % 7 === 0 ? "6:00-16:00" : "8:00-16:00" });
    dd++;
    if (dd > dim(yy, mm)) { dd = 1; mm++; if (mm > 12) { mm = 1; yy++; } }
  }
  return rows;
}

// เคส 1000 แถว ถามเรื่องเวร -> ได้ไม่เกิน 30 บรรทัด และอยู่ในหน้าต่าง [today-7, tomorrow+7] ค่ะ
{
  const all = makeRows(2025, 1, 1, 1000);
  const out = buildScheduleContext(all, {
    todayKey: "2026-12-02",
    tomorrowKey: "2026-12-03",
    userText: "พรุ่งนี้แม่เวรอะไรคะ",
  });
  const lines = out.split("\n").filter((l) => l.trim());
  check(lines.length > 0, "ถามเวร: ได้ตารางกลับมาไม่ว่างเปล่า");
  check(lines.length <= 30, `ถามเวร: ไม่เกิน 30 บรรทัด (ได้ ${lines.length})`);
  check(lines.every((l) => {
    const k = l.slice(0, 10);
    return k >= "2026-11-25" && k <= "2026-12-10";
  }), "ถามเวร: ทุกแถวอยู่ในหน้าต่าง [today-7, tomorrow+7]");
}

// เคสวันอื่นที่ข้อความอ้างถึง (YYYY-MM-DD นอกหน้าต่าง) ต้องติดมาด้วยค่ะ
{
  const all = makeRows(2025, 1, 1, 1000);
  const out = buildScheduleContext(all, {
    todayKey: "2026-12-02",
    tomorrowKey: "2026-12-03",
    userText: "วันที่ 2025-06-15 แม่เวรอะไรคะ",
  });
  check(out.includes("2025-06-15"), "วันนอกหน้าต่างที่อ้างถึง: ติดมาในตาราง");
  const lines = out.split("\n").filter((l) => l.trim());
  check(lines.length <= 30, `วันนอกหน้าต่าง: รวมแล้วยังไม่เกิน 30 บรรทัด (ได้ ${lines.length})`);
}

// เคสถามเรื่องอื่น (ไม่เกี่ยวกับเวร) -> ว่าง ไม่แปะตารางเลยค่ะ
{
  const all = makeRows(2025, 1, 1, 1000);
  const out = buildScheduleContext(all, {
    todayKey: "2026-12-02",
    tomorrowKey: "2026-12-03",
    userText: "ริริญกินนมกี่ออนซ์คะ",
  });
  check(out === "", "ถามเรื่องอื่น: scheduleText ว่าง");
}

// เคส system prompt ของอารายา มีตารางโค้ดครบ (ห้ามตอบรหัสเวรผิดเพราะเดาเอง) ค่ะ
{
  check(aiSrc.includes("D9=8:00-16:00"), "โค้ดแมป: มี D9=8:00-16:00");
  check(aiSrc.includes("A12=8:00-20:00"), "โค้ดแมป: มี A12=8:00-20:00");
  check(aiSrc.includes("M1=6:00-14:00"), "โค้ดแมป: มี M1=6:00-14:00");
  check(aiSrc.includes("A30=8:00-22:00"), "โค้ดแมป: มี A30=8:00-22:00");
  check(aiSrc.includes("A49=6:00-16:00"), "โค้ดแมป: มี A49=6:00-16:00");
  check(aiSrc.includes("X=หยุด"), "โค้ดแมป: มี X=หยุด");
}

console.log(`ผ่านทั้งหมด ${passed} ข้อค่ะ`);
