// tests/shift.test.js — regression tests กันรหัสเวรพังค่ะ
// รันด้วย: npm test (node ล้วน ไม่ใช้ framework ค่ะ)
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const getShiftCategory = require("../shared/shiftCategory");
const getShiftCategoryLabel = getShiftCategory.getShiftCategoryLabel;

// โหลด parseShiftEasy จาก server/index.js (ไม่ได้ export)
// โดยตัดซอร์สเฉพาะฟังก์ชันที่ต้องใช้ แล้วประเมินผลค่ะ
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
// parseShiftEasy พึ่ง toAsciiDigits อย่างเดียว ดึงมาสองตัวพอค่ะ
const helperSrc =
  extractFunction(serverSrc, "toAsciiDigits") + "\n" +
  extractFunction(serverSrc, "parseShiftEasy");
const parseShiftEasy = new Function(`${helperSrc}\nreturn parseShiftEasy;`)();

let passed = 0;
function check(actual, expected, name) {
  assert.equal(actual, expected, `${name} ควรได้ ${expected} แต่ได้ ${actual} ค่ะ`);
  passed++;
  console.log(`ok - ${name} ค่ะ`);
}

// --- parseShiftEasy: รหัสย่อ -> ช่วงเวลา ---
check(parseShiftEasy("M1A49"), "6:00-16:00", "M1A49->6:00-16:00");
check(parseShiftEasy("A49"), "6:00-16:00", "A49->6:00-16:00");
check(parseShiftEasy("M1"), "6:00-14:00", "M1->6:00-14:00");
check(parseShiftEasy("D9"), "8:00-16:00", "D9->8:00-16:00");
check(parseShiftEasy("D9A12"), "8:00-20:00", "D9A12->8:00-20:00");
check(parseShiftEasy("A12"), "8:00-20:00", "A12->8:00-20:00");
check(parseShiftEasy("D9A30"), "8:00-22:00", "D9A30->8:00-22:00");
check(parseShiftEasy("A30"), "8:00-22:00", "A30->8:00-22:00");
check(parseShiftEasy("X"), "หยุด", "X->หยุด");

// --- getShiftCategory: ช่วงเวลา/คำ -> หมวด ---
check(getShiftCategory("6:00-16:00"), "shift_6_16", "6:00-16:00->shift_6_16");
check(getShiftCategory("6-16"), "shift_6_16", "6-16->shift_6_16");
check(getShiftCategory("8:00-16:00"), "shift_8_16", "8:00-16:00->shift_8_16");
check(getShiftCategory("8-16"), "shift_8_16", "8-16->shift_8_16");
check(getShiftCategory("กลางคืน"), "night", "กลางคืน->night");
check(getShiftCategory("หยุด"), "off", "หยุด->off");
check(getShiftCategory("M1A49"), "other", "M1A49->other (รับเฉพาะช่วงเวลา)");

// --- getShiftCategoryLabel: หมวด -> ป้ายภาษาไทย ---
check(getShiftCategoryLabel("shift_6_16"), "6:00-16:00", "label shift_6_16");
check(getShiftCategoryLabel("off"), "หยุด", "label off");

console.log(`ผ่านทั้งหมด ${passed} ข้อค่ะ`);
