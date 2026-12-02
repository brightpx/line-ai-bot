// tests/quickreply.test.js — quick reply ปุ่มรหัสเวร + ปุ่มวันที่ สำหรับ /เวร ค่ะ
// รันด้วย: node tests/quickreply.test.js (node ล้วน ไม่ใช้ framework ค่ะ)
process.env.LINE_CHANNEL_ACCESS_TOKEN = process.env.LINE_CHANNEL_ACCESS_TOKEN || "test-token-qr";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const lineApi = require("../server/lineApi");

let passed = 0;
function check(cond, name) {
  assert.ok(cond, `${name} ไม่ผ่านค่ะ`);
  passed++;
  console.log(`ok - ${name} ค่ะ`);
}

async function main() {
  // --- exports ---
  check(typeof lineApi.replyQuickReply === "function", "lineApi exports replyQuickReply เป็น function");
  check(typeof lineApi.replyFlex === "function", "lineApi exports replyFlex เป็น function");

  // --- payload shape ตาม LINE Messaging API ---
  const axios = require("axios");
  const origPost = axios.post;
  let captured = null;
  axios.post = async (url, body, opts) => {
    captured = { url, body, opts };
    return { data: {} };
  };
  try {
    await lineApi.replyQuickReply("tok123", "เลือกเวรได้เลยค่ะ", [
      { label: "D9", text: "/เวร วันนี้ D9" },
    ]);
  } finally {
    axios.post = origPost;
  }
  check(captured && captured.url === "https://api.line.me/v2/bot/message/reply", "replyQuickReply ยิง reply endpoint");
  check(captured.body.replyToken === "tok123", "replyQuickReply ส่ง replyToken ถูก");
  const msg = captured.body.messages && captured.body.messages[0];
  check(msg && msg.type === "text" && msg.text === "เลือกเวรได้เลยค่ะ", "replyQuickReply ส่ง text ถูก");
  assert.deepEqual(
    msg.quickReply.items,
    [{ type: "action", action: { type: "message", label: "D9", text: "/เวร วันนี้ D9" } }],
    "quickReply items ตรงฟอร์แมต LINE ค่ะ"
  );
  passed++;
  console.log("ok - quickReply items ตรงฟอร์แมต LINE ค่ะ");

  // --- ปุ่มใน server/index.js: 7 รหัสเวร + 3 วันที่ ---
  const serverSrc = fs.readFileSync(path.join(__dirname, "..", "server", "index.js"), "utf8");
  function extractFunction(src, name) {
    const marker = `function ${name}(`;
    const start = src.indexOf(marker);
    assert.ok(start !== -1, `ไม่พบฟังก์ชัน ${name} ใน server/index.js ค่ะ`);
    let i = src.indexOf("{", start);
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
  const helperSrc =
    extractFunction(serverSrc, "toAsciiDigits") + "\n" +
    extractFunction(serverSrc, "pad2") + "\n" +
    extractFunction(serverSrc, "toKey") + "\n" +
    extractFunction(serverSrc, "isValidKey") + "\n" +
    extractFunction(serverSrc, "addDaysKey") + "\n" +
    extractFunction(serverSrc, "parseShiftEasy") + "\n" +
    extractFunction(serverSrc, "parseSingleDateEasy") + "\n" +
    extractFunction(serverSrc, "expandDateExpr") + "\n" +
    extractFunction(serverSrc, "buildShiftQuickReplyItems") + "\n" +
    extractFunction(serverSrc, "buildDateQuickReplyItems");
  const helpers = new Function(`${helperSrc}\nreturn { parseShiftEasy, expandDateExpr, addDaysKey, buildShiftQuickReplyItems, buildDateQuickReplyItems };`)();

  const shiftItems = helpers.buildShiftQuickReplyItems("วันนี้");
  const shiftLabels = shiftItems.map((x) => x.label);
  for (const code of ["D9", "A12", "M1", "A30", "A49", "X", "กลางคืน"]) {
    check(shiftLabels.includes(code), `ปุ่มเวรมี ${code}`);
  }
  const dateItems = helpers.buildDateQuickReplyItems();
  const dateByLabel = Object.fromEntries(dateItems.map((x) => [x.label, x.text]));
  for (const w of ["วันนี้", "พรุ่งนี้", "มะรืน"]) {
    check(w in dateByLabel, `ปุ่มวันที่ ${w}`);
    check(dateByLabel[w] === `/เวร ${w}`, `ปุ่มวันที่ ${w} ส่งแบบมี /เวร นำหน้า`);
  }
  check(shiftItems.length + dateItems.length <= 13, "ปุ่มรวมไม่เกิน 13 (โควตา LINE quick reply)");

  // --- ปุ่มกดแล้วต้องวิ่งผ่าน parse path เดิมได้ (ไม่เปลี่ยน logic) ---
  const baseKey = "2026-12-02";
  const expectedShift = {
    D9: "8:00-16:00",
    A12: "8:00-20:00",
    M1: "6:00-14:00",
    A30: "8:00-22:00",
    A49: "6:00-16:00",
    X: "หยุด",
    "กลางคืน": "กลางคืน",
  };
  for (const item of shiftItems) {
    const body = String(item.text).replace(/^\/เวร\s*/, "").trim();
    const tokens = body.split(/\s+/);
    const datePart = tokens.slice(0, tokens.length - 1).join(" ");
    const shiftPart = tokens[tokens.length - 1];
    const dates = helpers.expandDateExpr(datePart, baseKey);
    assert.deepEqual(dates, [baseKey], `ปุ่ม ${item.label} วันที่ผ่าน parse เดิมได้ค่ะ`);
    assert.equal(helpers.parseShiftEasy(shiftPart), expectedShift[item.label], `ปุ่ม ${item.label} รหัสผ่าน parseShiftEasy เดิมได้ค่ะ`);
    passed += 2;
    console.log(`ok - ปุ่ม ${item.label} วิ่งผ่าน parse path เดิมได้ค่ะ`);
  }

  // --- ปุ่มวันที่ต้องวิ่งผ่าน expandDateExpr เดิมได้ (มีวันที่แต่ยังไม่มีรหัส) ---
  const expectedDate = {
    "วันนี้": baseKey,
    "พรุ่งนี้": helpers.addDaysKey(baseKey, 1),
    "มะรืน": helpers.addDaysKey(baseKey, 2),
  };
  for (const item of dateItems) {
    const body = String(item.text).replace(/^\/เวร\s*/, "").trim();
    const dates = helpers.expandDateExpr(body, baseKey);
    assert.deepEqual(dates, [expectedDate[item.label]], `ปุ่มวันที่ ${item.label} ผ่าน expandDateExpr เดิมได้ค่ะ`);
    passed++;
    console.log(`ok - ปุ่มวันที่ ${item.label} วิ่งผ่าน parse path เดิมได้ค่ะ`);
  }

  // --- /เวร ว่างต้องส่ง quick reply (wiring) ---
  const verPos = serverSrc.indexOf('startsWith("/เวร")');
  assert.ok(verPos !== -1, "มี handler /เวร ค่ะ");
  const holidayPos = serverSrc.indexOf('startsWith("/วันหยุด")', verPos);
  const verRegion = serverSrc.slice(verPos, holidayPos !== -1 ? holidayPos : verPos + 6000);
  check(verRegion.includes("replyQuickReply"), "/เวร ว่างส่ง replyQuickReply");
  check(verRegion.includes("buildShiftQuickReplyItems"), "/เวร ว่างใช้ปุ่มรหัสเวร");
  check(verRegion.includes("buildDateQuickReplyItems"), "/เวร ว่างใช้ปุ่มวันที่");
  check(verRegion.includes("เวรอะไรคะ"), "/เวร วันที่อย่างเดียวถามรหัสเวรต่อ");
  check(!serverSrc.includes('userText === "วันนี้"'), "ไม่มีดักคำเปล่า วันนี้/พรุ่งนี้/มะรืน แล้ว");

  console.log(`ผ่านทั้งหมด ${passed} ข้อค่ะ`);
}

main().catch((err) => {
  console.error(`FAIL: ${err && err.message ? err.message : err} ค่ะ`);
  process.exit(1);
});
