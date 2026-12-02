// tests/milestone.test.js — milestone + photo timeline (pure, ไม่ต้องใช้ DB จริงค่ะ)
// รันด้วย: node tests/milestone.test.js (node ล้วน ไม่ใช้ framework ค่ะ)
// หมายเหตุ: server/db.js ต้องใช้ DATABASE_URL ตั้งแต่ require จึงไม่ require ตรง ๆ
// แต่โหลด pure helpers จาก server/index.js ด้วยการตัดซอร์ส + ตรวจ SQL/route/HTML เป็นสตริงค่ะ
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
// รวมซอร์ส helpers ไว้ในสโคปเดียว (validateMilestoneInput เรียก isValidKey ได้ค่ะ)
const helpers = new Function(
  `${extractFunction(serverSrc, "isValidKey")}\n` +
  `${extractFunction(serverSrc, "validateMilestoneInput")}\n` +
  `${extractFunction(serverSrc, "buildMilestonePhotoName")}\n` +
  `${extractFunction(serverSrc, "sortMilestones")}\n` +
  `return { isValidKey, validateMilestoneInput, buildMilestonePhotoName, sortMilestones };`
)();
const { validateMilestoneInput, buildMilestonePhotoName, sortMilestones } = helpers;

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

// 1. วันที่ปฏิทินไม่มีจริงต้องตก (2026-02-30) ค่ะ
{
  const r = validateMilestoneInput({ happened_on: "2026-02-30", title: "คว่ำแล้ว" });
  check(r && r.ok === false, "validate: วันที่ไม่มีจริง 2026-02-30 ตก");
}

// 2. รูปแบบวันที่ผิดต้องตกค่ะ
{
  const r = validateMilestoneInput({ happened_on: "not-a-date", title: "คว่ำแล้ว" });
  check(r && r.ok === false, "validate: รูปแบบวันที่ผิด ตก");
}

// 3. title ว่างต้องตกค่ะ
{
  const r = validateMilestoneInput({ happened_on: "2026-12-01", title: "   " });
  check(r && r.ok === false, "validate: title ว่าง ตก");
}

// 4. ข้อมูลถูก (ไม่มีรูป) ต้องผ่านค่ะ
{
  const r = validateMilestoneInput({ happened_on: "2026-12-01", title: "คว่ำแล้ว", note: "เก่งมาก" });
  check(r && r.ok === true, "validate: ข้อมูลถูกผ่าน");
  check(r.value && r.value.happened_on === "2026-12-01", "validate: คืน happened_on ตรง");
}

// 5. รูปเกิน 2MB ต้องตกค่ะ
{
  const big = Buffer.alloc(2 * 1024 * 1024 + 1, 7).toString("base64");
  const r = validateMilestoneInput({
    happened_on: "2026-12-01",
    title: "รูปใหญ่",
    photoBase64: big,
    photoType: "image/jpeg",
  });
  check(r && r.ok === false, "validate: รูปเกิน 2MB ตก");
}

// 6. รูปไม่ใช่ jpg/png ต้องตกค่ะ
{
  const small = Buffer.from("tiny-image-bytes").toString("base64");
  const gif = validateMilestoneInput({
    happened_on: "2026-12-01",
    title: "รูป gif",
    photoBase64: small,
    photoType: "image/gif",
  });
  check(gif && gif.ok === false, "validate: image/gif ตก");
  const pdf = validateMilestoneInput({
    happened_on: "2026-12-01",
    title: "ไฟล์ pdf",
    photoBase64: small,
    photoType: "application/pdf",
  });
  check(pdf && pdf.ok === false, "validate: application/pdf ตก");
}

// 7. รูป jpg/png ขนาดเล็กต้องผ่าน + ได้ชื่อไฟล์ .jpg/.png ค่ะ
{
  const small = Buffer.from("tiny-image-bytes").toString("base64");
  const jpg = validateMilestoneInput({
    happened_on: "2026-12-01",
    title: "ยิ้มแรก",
    photoBase64: small,
    photoType: "image/jpeg",
  });
  check(jpg && jpg.ok === true, "validate: image/jpeg เล็กผ่าน");
  const png = validateMilestoneInput({
    happened_on: "2026-12-01",
    title: "คลานแล้ว",
    photoBase64: small,
    photoType: "image/png",
  });
  check(png && png.ok === true, "validate: image/png เล็กผ่าน");
  check(/\.jpg$/.test(buildMilestonePhotoName("2026-12-01", "image/jpeg", "abc123")), "photoName: jpeg → .jpg");
  check(/\.png$/.test(buildMilestonePhotoName("2026-12-01", "image/png", "abc123")), "photoName: png → .png");
  check(buildMilestonePhotoName("2026-12-01", "image/jpeg", "abc123").indexOf("2026-12-01") === 0, "photoName: ขึ้นต้นด้วยวันที่");
}

// 8. SQL migration: CREATE TABLE IF NOT EXISTS milestones + คอลัมน์ครบค่ะ
{
  check(dbSrc.includes("CREATE TABLE IF NOT EXISTS milestones"), "migration: มี CREATE TABLE IF NOT EXISTS milestones");
  check(dbSrc.includes("happened_on"), "migration: มีคอลัมน์ happened_on");
  check(dbSrc.includes("photo_path"), "migration: มีคอลัมน์ photo_path");
  check(dbSrc.includes("title"), "migration: มีคอลัมน์ title");
  check(dbSrc.includes("note"), "migration: มีคอลัมน์ note");
  check(dbSrc.includes("createMilestone"), "db: มี helper createMilestone");
  check(dbSrc.includes("listMilestones"), "db: มี helper listMilestones");
}

// 9. route shape: GET สาธารณะ + POST ต้องผ่าน Basic auth + รับ base64 ไม่เกิน 2MB ค่ะ
{
  check(serverSrc.includes("/api/milestones"), "route: มี /api/milestones");
  check(serverSrc.includes("app.get(\"/api/milestones\"") || serverSrc.includes("app.get('/api/milestones'"), "route: มี GET /api/milestones");
  check(serverSrc.includes("app.post(\"/api/milestones\"") || serverSrc.includes("app.post('/api/milestones'"), "route: มี POST /api/milestones");
  const postIdx = serverSrc.indexOf("app.post(\"/api/milestones\"") !== -1
    ? serverSrc.indexOf("app.post(\"/api/milestones\"")
    : serverSrc.indexOf("app.post('/api/milestones'");
  check(postIdx !== -1 && serverSrc.slice(Math.max(0, postIdx - 200), postIdx + 200).includes("requireAdmin"), "route: POST ต้องผ่าน requireAdmin ก่อน");
  check(serverSrc.includes("/uploads"), "route: มี static/serving /uploads (ไม่เก็บ blob ใน PG)");
  check(/express\.json\(\{\s*limit:\s*["']3mb["']\s*\}\)/.test(serverSrc), "route: express.json limit 3mb รองรับรูป base64 ≤2MB");
}

// 10. timeline HTML: มีไฟล์ + เรียงตาม happened_on + วันที่ไทย + escapeHtml + แสดงรูปค่ะ
{
  const htmlPath = path.join(__dirname, "..", "web", "milestone.html");
  check(fs.existsSync(htmlPath), "มี web/milestone.html");
  const html = fs.readFileSync(htmlPath, "utf8");
  check(html.includes("/api/milestones"), "timeline: ดึงข้อมูลจาก /api/milestones");
  check(html.includes("happened_on") && html.includes(".sort("), "timeline: เรียง entries ตาม happened_on");
  check(html.includes("escapeHtml"), "timeline: มี escapeHtml กัน XSS");
  check(html.includes("th-TH") || html.includes("เดือน") || html.includes("พ.ศ."), "timeline: แสดงวันที่แบบไทย");
  check(html.includes("photo_path"), "timeline: แสดงรูปจาก photo_path");
  check(!html.includes("toISOString"), "timeline: ไม่ใช้ toISOString (กันวันเลื่อนตามเขตเวลา)");
  // ตรวจฟังก์ชันเรียงฝั่งเซิร์ฟเวอร์ด้วยข้อมูลจริงค่ะ
  const rows = [
    { happened_on: "2026-09-01", title: "ยืน" },
    { happened_on: "2026-03-12", title: "เกิด" },
    { happened_on: "2026-06-01", title: "คลาน" },
  ];
  const sorted = sortMilestones(rows);
  check(
    sorted[0].title === "เกิด" && sorted[1].title === "คลาน" && sorted[2].title === "ยืน",
    "sort: entries เก่า→ใหม่ตาม happened_on"
  );
}

// 11. uploads ถูก gitignore (ไม่ commit รูป) + dashboard ลิงก์ไป timeline ค่ะ
{
  const gitignore = fs.readFileSync(path.join(__dirname, "..", ".gitignore"), "utf8");
  check(/(^|\n)uploads\//.test(gitignore), ".gitignore: มี uploads/");
  const dash = fs.readFileSync(path.join(__dirname, "..", "web", "dashboard.html"), "utf8");
  check(dash.includes("/milestone"), "dashboard: มีลิงก์ไป /milestone");
}

console.log(`ผ่านทั้งหมด ${passed} ข้อค่ะ`);
