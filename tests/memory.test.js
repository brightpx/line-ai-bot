// tests/memory.test.js — memory tags/expiry/search (pure, ไม่ต้องใช้ DB จริงค่ะ)
// รันด้วย: node tests/memory.test.js (node ล้วน ไม่ใช้ framework ค่ะ)
// หมายเหตุ: server/db.js ต้องใช้ DATABASE_URL ตั้งแต่ require จึงไม่ require ตรง ๆ
// แต่โหลด pure helpers จาก server/index.js ด้วยการตัดซอร์ส + ตรวจ migration SQL เป็นสตริงค่ะ
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// โหลดฟังก์ชันจาก server/index.js (ไม่ได้ export) โดยตัดซอร์สเฉพาะฟังก์ชัน
// แล้วประเมินผลค่ะ (กัน require ทั้งไฟล์แล้วเซิร์ฟเวอร์รัน)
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
// รวมซอร์ส helpers ไว้ในสโคปเดียว (parseMemoryInput เรียก normalizeTag ได้ค่ะ)
const helpers = new Function(
  `${extractFunction(serverSrc, "toAsciiDigits")}\n` +
  `${extractFunction(serverSrc, "normalizeTag")}\n` +
  `${extractFunction(serverSrc, "isExpired")}\n` +
  `${extractFunction(serverSrc, "parseMemoryInput")}\n` +
  `${extractFunction(serverSrc, "buildSearchSQL")}\n` +
  `return { normalizeTag, isExpired, parseMemoryInput, buildSearchSQL };`
)();
const { normalizeTag, isExpired, parseMemoryInput, buildSearchSQL } = helpers;

const dbSrc = fs.readFileSync(
  path.join(__dirname, "..", "server", "db.js"),
  "utf8"
);

let passed = 0;
function check(cond, name) {
  assert.ok(cond, `${name} ไม่ผ่านค่ะ`);
  passed++;
  console.log(`ok - ${name} ค่ะ`);
}

// pure: "#แพ้ยา" → tags ["แพ้ยา"] ค่ะ
{
  const p = parseMemoryInput("ริริญแพ้ยานอนหลับ #แพ้ยา");
  check(p.content === "ริริญแพ้ยานอนหลับ", "parse: ตัด #tag ออกจาก content");
  check(JSON.stringify(p.tags) === JSON.stringify(["แพ้ยา"]), 'parse: "#แพ้ยา" → tags ["แพ้ยา"]');
  check(p.expiresAt === null, "parse: ไม่มีหมดอายุ → expiresAt null");
}

// หลายแท็ก + ตัวพิมพ์เล็ก-ใหญ่ (normalize) ค่ะ
{
  const p = parseMemoryInput("กินข้าว #Health #สุขภาพ");
  check(p.content === "กินข้าว", "parse: หลายแท็ก → content สะอาด");
  check(JSON.stringify(p.tags) === JSON.stringify(["health", "สุขภาพ"]), "parse: normalize lower + ตัด #");
}

// หมดอายุ YYYY-MM-DD ค่ะ
{
  const p = parseMemoryInput("นมกล่องนี้ หมดอายุ 2026-12-10 #นม");
  check(p.expiresAt === "2026-12-10", "parse: หมดอายุ YYYY-MM-DD");
  check(JSON.stringify(p.tags) === JSON.stringify(["นม"]), "parse: เจอ tag คู่กับหมดอายุ");
  check(p.content === "นมกล่องนี้", "parse: ตัดส่วนหมดอายุออกจาก content");
}

// เลขไทย (toAsciiDigits pattern) ค่ะ
{
  const p = parseMemoryInput("ยา หมดอายุ ๒๐๒๖-๑๒-๑๐");
  check(p.expiresAt === "2026-12-10", "parse: หมดอายุเลขไทย → YYYY-MM-DD");
}

// normalizeTag เดี่ยว ๆ ค่ะ
{
  check(normalizeTag("#แพ้ยา ") === "แพ้ยา", "normalizeTag: ตัด # + trim");
  check(normalizeTag("#Health") === "health", "normalizeTag: lowercase");
  check(normalizeTag("  สุขภาพ  ") === "สุขภาพ", "normalizeTag: ไม่มี # ก็ trim");
}

// search match: SQL มี ILIKE ทั้ง content+tags ค่ะ
{
  const s = buildSearchSQL("แพ้ยา", "");
  check(s.text.includes("ILIKE"), "search: SQL มี ILIKE");
  check(s.text.includes("content"), "search: ค้นใน content");
  check(s.values.includes("%แพ้ยา%"), "search: values มี %แพ้ยา%");
}

// tag filter: normalize แล้วเทียบแบบเท่ากันทั้งแท็กค่ะ
{
  const s = buildSearchSQL("", "#แพ้ยา");
  check(s.values.includes("แพ้ยา"), "search tag: values มีแพ้ยา (ตัด # แล้ว)");
  check(s.text.includes("ANY"), "search tag: เทียบกับอาร์เรย์ tags");
}

// ไม่มี q/tag ก็ยังกรองหมดอายุเสมอค่ะ
{
  const s = buildSearchSQL("", "");
  check(s.values.length === 0, "search ว่าง: ไม่มี values");
  check(s.text.includes("expires_at"), "search ว่าง: ยังมีเงื่อนไข expires_at");
}

// expired (เมื่อวาน) ถูกกรองออก — จำลอง loadMemory filter ค่ะ
{
  const rows = [
    { content: "ริริญแพ้ยานอนหลับ", tags: ["แพ้ยา"], expires_at: null },
    { content: "นมหมดแล้ว", tags: [], expires_at: "2026-12-01" },
    { content: "วัคซีนพรุ่งนี้", tags: ["สุขภาพ"], expires_at: "2026-12-03" },
  ];
  const todayKey = "2026-12-02";
  const visible = rows.filter((r) => !isExpired(r.expires_at, todayKey));
  check(isExpired("2026-12-01", todayKey) === true, "isExpired: เมื่อวาน → true");
  check(isExpired("2026-12-02", todayKey) === false, "isExpired: วันนี้ → false");
  check(isExpired(null, todayKey) === false, "isExpired: null → false");
  check(visible.length === 2, "filter: เหลือ 2 แถว (เมื่อวานหลุด)");
  check(visible.some((r) => r.tags.includes("แพ้ยา")), "filter: แถว #แพ้ยา ยังอยู่");
}

// migration SQL: ALTER TABLE IF NOT EXISTS tags/expires_at (ห้ามลบข้อมูลเดิม) ค่ะ
{
  check(dbSrc.includes("ALTER TABLE"), "migration: มี ALTER TABLE");
  check(dbSrc.includes("IF NOT EXISTS"), "migration: มี IF NOT EXISTS");
  check(dbSrc.includes("tags"), "migration: มีคอลัมน์ tags");
  check(dbSrc.includes("expires_at"), "migration: มีคอลัมน์ expires_at");
}

// db: loadMemory + /ลืม ต้องกรอง/ค้นรวม tags ค่ะ
{
  check(dbSrc.includes("expires_at IS NULL"), "db: loadMemory กรองหมดอายุ");
  check(dbSrc.includes("getMemoriesSearch"), "db: มี getMemoriesSearch");
}

// admin API: รองรับ ?q= &tag= ค่ะ
{
  check(serverSrc.includes("req.query.q"), "admin API: อ่าน ?q=");
  check(serverSrc.includes("req.query.tag"), "admin API: อ่าน ?tag=");
}

console.log(`ผ่านทั้งหมด ${passed} ข้อค่ะ`);
