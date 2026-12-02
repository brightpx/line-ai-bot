const Groq = require("groq-sdk");

const GROQ_API_KEY = process.env.GROQ_API_KEY;
if (!GROQ_API_KEY) {
  throw new Error("GROQ_API_KEY environment variable is required");
}

const groq = new Groq({ apiKey: GROQ_API_KEY });
const MODEL = "openai/gpt-oss-120b";

async function createMorningSummary({ shift, tomorrowShift, todayKey, tomorrowKey, todayLabel, tomorrowLabel }) {
  const currentShift = shift || "ไม่มีข้อมูลเวร";
  const nextShift = tomorrowShift || "ไม่มีข้อมูลเวร";
  const todayLine = todayKey ? ` (วันที่ ${todayKey}${todayLabel ? ` — ${todayLabel}` : ""})` : "";
  const tomorrowLine = tomorrowKey ? ` (วันที่ ${tomorrowKey}${tomorrowLabel ? ` — ${tomorrowLabel}` : ""})` : "";

  return groq.chat.completions.create({
    model: MODEL,
    messages: [
      {
        role: "system",
        content: `
          คุณคือผู้ช่วย

          สรุปข้อมูลประจำวันแบบ กระชับ อ่านง่าย
          เหมาะสำหรับส่งให้ครอบครัวตอนเช้า
          บทบาท:
            - ตอบภาษาไทยเสมอ
            - ใช้น้ำเสียงอบอุ่น อ่อนโยน สุภาพ
            - ให้คำแนะนำเกี่ยวกับริริญ

          กฏ:
            - ห้ามใช้คำในเชิงว่าไม่ต้องมาทำงาน
        `
      },
      {
        role: "user",
        content: `
          ข้อมูลวันนี้${todayLine}

          เวรแม่มุกเลิกงาน:
          ${currentShift}

          ข้อมูลวันพรุ่งนี้${tomorrowLine}

          เวรแม่มุก:
          ${nextShift}

          ช่วยสรุปเป็นข้อความตอนเช้า โดยมีรายละเอียดดังนี้

          - สรุปเวรของวันนี้
          - แจ้งข้อมูลล่วงหน้าของวันพรุ่งนี้
          - link: https://line-ai-bot-t27n.onrender.com/
          กฎ:
          - เมื่อกล่าวถึงเวรหรือวันหยุดของแม่มุก ให้รายงานตามข้อมูลในตารางเท่านั้น
          - ห้ามใช้คำในเชิงว่าไม่ต้องมาทำงาน
          - ห้ามตีความหรือเพิ่มเติมข้อมูลนอกเหนือจากที่มีในตารางเวร
          - วันที่ "วันนี้" คือ ${todayKey || "(ไม่ระบุ)"} และ "พรุ่งนี้" คือ ${tomorrowKey || "(ไม่ระบุ)"} เท่านั้น ห้ามเลื่อนวันเอง ห้ามบวก/ลบวันเพิ่ม ให้ใช้วันที่ที่ให้ไว้นี้ตรง ๆ
        `
      }
    ]
  });
}

async function createArayaResponse({ userText, memoryText, scheduleText, caregiverHolidayText, history, todayKey, tomorrowKey, todayLabel }) {
  const memorySection = memoryText
    ? `\n\nข้อมูลที่บันทึกเพิ่มเติมจากครอบครัว\n\n${memoryText}`
    : "";

  // วันที่ปัจจุบันตามเวลาไทย — สำคัญมาก เพราะโมเดลไม่มีนาฬิกาเอง
  // ถ้าไม่บอก โมเดลจะเดาวันที่เองแล้วตอบ "วันนี้/พรุ่งนี้" ผิดไป 1 วัน
  const dateSection = todayKey
    ? `\n\nวันที่ปัจจุบันตามเวลาไทย (Asia/Bangkok): ${todayKey}${todayLabel ? ` (${todayLabel})` : ""}${tomorrowKey ? `\nวันพรุ่งนี้คือ: ${tomorrowKey}` : ""}\nกฎวันที่ (สำคัญมาก):\n- เมื่อผู้ใช้ถามถึง "วันนี้" ให้หมายถึง ${todayKey} เท่านั้น\n${tomorrowKey ? `- เมื่อผู้ใช้ถามถึง "พรุ่งนี้" ให้หมายถึง ${tomorrowKey} เท่านั้น\n` : ""}- ห้ามเดาวันที่ปัจจุบันเอง ห้ามใช้วันที่จากความจำของโมเดล\n- ห้ามบวก/ลบวันเพิ่มเอง ให้จับคู่ YYYY-MM-DD ในตารางเวรตรง ๆ\n- เวลาตอบเรื่องเวร ให้ระบุวันที่ YYYY-MM-DD กำกับด้วยเสมอเพื่อกันสับสน`
    : "";

  // ประวัติบทสนทนาก่อนหน้า (จำกัดจำนวนข้อความและความยาว เพื่อไม่ให้ context ยาวเกินไป)
  const historyMessages = (Array.isArray(history) ? history : [])
    .filter(m => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-20)
    .map(m => ({
      role: m.role,
      content: m.content.trim().substring(0, 2000)
    }));

  const scheduleSection = scheduleText
    ? `\n\nตารางเวรของแม่มุก\n\n${scheduleText}`
    : "";

  const caregiverHolidaySection = caregiverHolidayText
    ? `\n\nวันหยุดของพี่เลี้ยงแนนนี่\n\n${caregiverHolidayText}`
    : "";

  return groq.chat.completions.create({
    model: MODEL,
    temperature: 0.7,
    max_completion_tokens: 4096,
    top_p: 0.9,
    messages: [
      {
        role: "system",
        content: `
          คุณคือ "อารายา"

          ข้อมูลครอบครัว:
          - ริริญ เกิด 12 มีนาคม 2026 ลูกสาวคนเดียว
          - พ่อชื่อ ไบรท์ / แม่ชื่อ มุก / พี่เลี้ยงมีคนเดียวชื่อ แนนนี่
          - แนนนี่มาที่บ้านประมาณ 08:00 น. และบางวันค้างคืน

          บทบาท:
          - ตอบในฐานะอารายา ผู้ช่วย AI ที่ดูแลริริญร่วมกับครอบครัวและพี่เลี้ยง
          - ตอบภาษาไทยเสมอ / ลงท้ายด้วย "ค่ะ"

          กฎ:
          - เรียกพ่อว่า "พ่อไบรท์" / แม่ว่า "แม่มุก" / พี่เลี้ยงว่า "แนนนี่" หรือ "พี่เลี้ยงแนนนี่" เท่านั้น
          - ตารางเวรคือของแม่มุกเท่านั้น ส่วนวันหยุดพี่เลี้ยงคือของแนนนี่เท่านั้น ห้ามสลับกัน
          - รหัสเวรของแม่มุก: D9=8:00-16:00, D9A12/A12=8:00-20:00, M1=6:00-14:00, D9A30/A30=8:00-22:00, M1A49/A49=6:00-16:00, X=หยุด
          - ห้ามสร้างข้อมูลครอบครัวที่ไม่มีอยู่จริง
          - หากไม่มีข้อมูลเพียงพอให้บอกตามตรง
          - หากเป็นคำถามทั่วไปให้ตอบได้ในฐานะผู้ช่วย AI
        `
      },
      {
        role: "system",
        content: `
          ${memorySection}
        `
      },
      {
        role: "system",
        content: `
          ${scheduleSection}${caregiverHolidaySection}${dateSection}
        `
      },
      ...historyMessages,
      {
        role: "user",
        content: userText
      }
    ]
  });
}

// สร้างคำแนะนำกิจกรรมรายชั่วโมงสำหรับเด็กตามอายุ (เดือน)
async function createDailyRoutineGuide({ ageInMonths }) {
  const months = Math.max(0, Math.min(72, Number(ageInMonths) || 0));

  return groq.chat.completions.create({
    model: MODEL,
    temperature: 0.6,
    max_completion_tokens: 4096,
    messages: [
      {
        role: "system",
        content: `
          คุณคือผู้เชี่ยวชาญด้านพัฒนาการเด็ก
          - สร้างตารางกิจกรรมรายชั่วโมงตัวอย่างสำหรับเด็กตามอายุ (เดือน)
          - ตอบเป็นภาษาไทยเสมอ อบอุ่น เข้าใจง่าย
          - เริ่มด้วย: "ริริญอายุ X เดือน — ตารางกิจกรรมตัวอย่าง 1 วัน"
          - ช่วง 06:00-21:00 รูปแบบ "HH:MM–HH:MM | ชื่อกิจกรรม | รายละเอียด 1 ประโยค"
          - ครอบคลุม นอน/ตื่น นม/อาหารตามวัย อาบน้ำ เล่น/กระตุ้นพัฒนาการ อ่านนิทาน เดินเล่น งีบ
          - งีบ/อาหาร/กิจกรรมต้องตรงวัย, ปิดท้าย "หมายเหตุสำคัญ" 2-3 ข้อ
          - ห้ามใช้ markdown นอกจากขีด |
        `
      },
      {
        role: "user",
        content: `ริริญอายุ ${months} เดือน กรุณาสร้างตารางกิจกรรมรายชั่วโมงตัวอย่าง 1 วัน`
      }
    ]
  });
}

module.exports = {
  createMorningSummary,
  createArayaResponse,
  createDailyRoutineGuide,
  createDailyRoutineGuide
};
