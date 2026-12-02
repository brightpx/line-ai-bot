// tests/pwa.test.js — PWA ติดตั้งได้ + ฟอร์มด่วนบันทึกเวรจากเว็บค่ะ
// รันด้วย: node tests/pwa.test.js (node ล้วน ไม่ใช้ framework ค่ะ)
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

let passed = 0;
function check(cond, name) {
  assert.ok(cond, `${name} ไม่ผ่านค่ะ`);
  passed++;
  console.log(`ok - ${name} ค่ะ`);
}

async function main() {
  const webDir = path.join(__dirname, "..", "web");

  // --- 1. manifest.json ต้องมี + short_name + standalone + icons 192/512 ---
  const manifestPath = path.join(webDir, "manifest.json");
  check(fs.existsSync(manifestPath), "มี web/manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  check(typeof manifest.short_name === "string" && manifest.short_name.length > 0, "manifest มี short_name");
  check(manifest.display === "standalone", "manifest display เป็น standalone");
  check(Array.isArray(manifest.icons) && manifest.icons.length > 0, "manifest มี icons");
  const sizes = (manifest.icons || []).map((i) => String(i.sizes || ""));
  check(sizes.some((s) => s.includes("192")), "manifest มี icon 192");
  check(sizes.some((s) => s.includes("512")), "manifest มี icon 512");
  for (const icon of manifest.icons || []) {
    const iconFile = path.join(webDir, String(icon.src || "").replace(/^\//, ""));
    check(fs.existsSync(iconFile), `ไฟล์ icon มีจริง ${icon.src}`);
  }

  // --- 2. sw.js ต้องมี + cache shell + ห้าม cache /api/schedule ข้ามวัน ---
  const swPath = path.join(webDir, "sw.js");
  check(fs.existsSync(swPath), "มี web/sw.js");
  const sw = fs.readFileSync(swPath, "utf8");
  check(sw.includes("/api"), "sw.js จัดการ /api แยกจาก shell");
  check(sw.includes("caches"), "sw.js ใช้ Cache API สำหรับ app shell");
  check(sw.includes("fetch"), "sw.js มี fetch handler");
  check(!sw.includes("toISOString"), "sw.js ไม่ใช้ toISOString (กันวันเลื่อนตามเขตเวลา)");

  // --- 3. serve จริงผ่าน static: GET /manifest.json 200 + short_name, /sw.js 200 ---
  const express = require("express");
  const app = express();
  app.use(express.static(webDir));
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  try {
    const port = server.address().port;
    const base = `http://127.0.0.1:${port}`;
    const manifestRes = await fetch(`${base}/manifest.json`);
    check(manifestRes.status === 200, "GET /manifest.json คืน 200");
    const served = await manifestRes.json();
    check(typeof served.short_name === "string" && served.short_name.length > 0, "GET /manifest.json มี short_name");
    const swRes = await fetch(`${base}/sw.js`);
    check(swRes.status === 200, "GET /sw.js คืน 200");
    const swType = swRes.headers.get("content-type") || "";
    check(swType.includes("javascript"), "sw.js content-type เป็น javascript");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  // --- 4. dashboard: manifest link + ลงทะเบียน SW + ฟอร์มด่วน วันที่+รหัสเวร ---
  const dash = fs.readFileSync(path.join(webDir, "dashboard.html"), "utf8");
  check(dash.includes("manifest.json"), "dashboard link manifest");
  check(dash.includes("serviceWorker"), "dashboard ลงทะเบียน service worker");
  check(dash.includes("sw.js"), "dashboard อ้าง sw.js");
  check(dash.includes("/api/admin/schedule"), "ฟอร์มด่วน POST ไป /api/admin/schedule");
  check(dash.includes("work_date"), "ฟอร์มด่วนส่ง work_date");
  check(dash.includes("shift"), "ฟอร์มด่วนส่ง shift");
  for (const code of ["D9", "A12", "M1", "A30", "A49", "X"]) {
    check(dash.includes(`"${code}"`) || dash.includes(`>${code}`) || dash.includes(`value="${code}`), `ฟอร์มด่วนมีรหัส ${code}`);
  }
  check(dash.includes("กลางคืน"), "ฟอร์มด่วนมีรหัส กลางคืน");
  check(dash.includes('type="date"') || dash.includes("type='date'"), "ฟอร์มด่วนมี input วันที่");

  console.log(`ผ่านทั้งหมด ${passed} ข้อค่ะ`);
}

main().catch((err) => {
  console.error(`FAIL: ${err && err.message ? err.message : err} ค่ะ`);
  process.exit(1);
});
