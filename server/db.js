const { Pool, types } = require("pg");

// pg แปลงคอลัมน์ DATE เป็น Date ณ เที่ยงคืนตามเขตเวลาท้องถิ่นของเซิร์ฟเวอร์
// ถ้าเซิร์ฟเวอร์ไม่ได้เป็น UTC (เช่น Asia/Bangkok) การเรียก .toISOString() จะเลื่อนวันไป 1 วัน
// จึงสั่งให้คืนค่า DATE เป็นสตริง "YYYY-MM-DD" ตามที่เก็บในฐานข้อมูลตรง ๆ
// (type OID 1082 = DATE)
types.setTypeParser(1082, (value) => value);

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL environment variable is required");
}

const pool = new Pool({
  connectionString,
  ssl: {
    rejectUnauthorized: false
  }
});

// Timezone ของแอป — ใช้คำนวณ "วันนี้/พรุ่งนี้" ในฝั่ง SQL ให้ตรงกับเวลาไทย
// (DB บน Render เป็น UTC ถ้าใช้ CURRENT_DATE ตรง ๆ ช่วง 00:00-06:59 น. ไทย จะนับผิดไป 1 วัน)
const APP_TIMEZONE = process.env.APP_TIMEZONE || "Asia/Bangkok";

async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS memories (
      id SERIAL PRIMARY KEY,
      created_at TIMESTAMP DEFAULT NOW(),
      content TEXT NOT NULL
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS work_schedule (
      id SERIAL PRIMARY KEY,
      work_date DATE NOT NULL,
      shift TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS caregiver_holidays (
      id SERIAL PRIMARY KEY,
      holiday_date DATE NOT NULL,
      description TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS chat_messages (
      id SERIAL PRIMARY KEY,
      session_id TEXT NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_chat_messages_session
    ON chat_messages (session_id, id)
  `);
}

async function loadMemory(limit = 100) {
  const result = await pool.query(`
    SELECT *
    FROM memories
    ORDER BY created_at DESC
    LIMIT $1
  `, [limit]);

  return result.rows;
}

async function getMemoriesPaged(page = 1, pageSize = 20) {
  const limit = pageSize;
  const offset = (page - 1) * pageSize;
  const result = await pool.query(
    `
      SELECT *, COUNT(*) OVER() AS total_count
      FROM memories
      ORDER BY created_at DESC
      LIMIT $1 OFFSET $2
    `,
    [limit, offset]
  );
  const rows = result.rows.map(r => r);
  const total = rows.length > 0 ? Number(rows[0].total_count) : 0;
  return { rows, total };
}

async function saveMemory(text) {
  await pool.query(
    `
    INSERT INTO memories(content)
    VALUES($1)
    `,
    [text]
  );
}

async function deleteAllMemories() {
  await pool.query("DELETE FROM memories");
}

async function deleteMemoriesByKeyword(keyword) {
  await pool.query(
    `
    DELETE FROM memories
    WHERE content ILIKE $1
    `,
    [`%${keyword}%`]
  );
}

async function deleteMemoryById(id) {
  await pool.query(`DELETE FROM memories WHERE id = $1`, [id]);
}

async function updateMemory(id, content) {
  await pool.query(`UPDATE memories SET content = $2 WHERE id = $1`, [id, content]);
}

async function upsertWorkScheduleEntry(workDate, shift) {
  const existing = await pool.query(
    `
      SELECT id
      FROM work_schedule
      WHERE work_date = $1
    `,
    [workDate]
  );

  if (existing.rows.length > 0) {
    await pool.query(
      `
        UPDATE work_schedule
        SET shift = $2
        WHERE work_date = $1
      `,
      [workDate, shift]
    );
  } else {
    await pool.query(
      `
        INSERT INTO work_schedule (work_date, shift)
        VALUES ($1, $2)
      `,
      [workDate, shift]
    );
  }
}

async function deleteWorkScheduleEntry(workDate) {
  await pool.query(
    `
      DELETE FROM work_schedule
      WHERE work_date = $1
    `,
    [workDate]
  );
}

async function upsertCaregiverHoliday(holidayDate, description) {
  const existing = await pool.query(
    `
      SELECT id
      FROM caregiver_holidays
      WHERE holiday_date = $1
    `,
    [holidayDate]
  );

  if (existing.rows.length > 0) {
    await pool.query(
      `
        UPDATE caregiver_holidays
        SET description = $2
        WHERE holiday_date = $1
      `,
      [holidayDate, description]
    );
  } else {
    await pool.query(
      `
        INSERT INTO caregiver_holidays (holiday_date, description)
        VALUES ($1, $2)
      `,
      [holidayDate, description]
    );
  }
}

async function deleteCaregiverHolidayByDate(holidayDate) {
  await pool.query(
    `
      DELETE FROM caregiver_holidays
      WHERE holiday_date = $1
    `,
    [holidayDate]
  );
}

async function getCaregiverHolidaysPaged(page = 1, pageSize = 20) {
  const limit = pageSize;
  const offset = (page - 1) * pageSize;
  const result = await pool.query(
    `
      SELECT *, COUNT(*) OVER() AS total_count
      FROM caregiver_holidays
      ORDER BY holiday_date DESC
      LIMIT $1 OFFSET $2
    `,
    [limit, offset]
  );
  const rows = result.rows.map(r => r);
  const total = rows.length > 0 ? Number(rows[0].total_count) : 0;
  return { rows, total };
}

async function getCaregiverHolidaysByMonth(year, month) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    const now = new Date();
    year = now.getFullYear();
    month = now.getMonth() + 1;
  }

  const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
  const result = await pool.query(
    `
      SELECT *
      FROM caregiver_holidays
      WHERE holiday_date >= $1
        AND holiday_date < ($1::date + INTERVAL '1 month')
      ORDER BY holiday_date
    `,
    [startDate]
  );
  return result.rows;
}

async function getAllCaregiverHolidays(limit = 1000) {
  const safeLimit = Math.max(1, Math.min(5000, Number(limit) || 1000));
  const result = await pool.query(
    `
      SELECT *
      FROM caregiver_holidays
      ORDER BY holiday_date
      LIMIT $1
    `,
    [safeLimit]
  );

  return result.rows;
}

async function getAllWorkSchedule(limit = 1000) {
  const result = await pool.query(
    `
      SELECT *
      FROM work_schedule
      ORDER BY work_date
      LIMIT $1
    `,
    [limit]
  );

  return result.rows;
}

async function getWorkSchedulePaged(page = 1, pageSize = 20) {
  const limit = pageSize;
  const offset = (page - 1) * pageSize;
  const result = await pool.query(
    `
      SELECT *, COUNT(*) OVER() AS total_count
      FROM work_schedule
      ORDER BY work_date
      LIMIT $1 OFFSET $2
    `,
    [limit, offset]
  );
  const rows = result.rows.map(r => r);
  const total = rows.length > 0 ? Number(rows[0].total_count) : 0;
  return { rows, total };
}

async function getTodayShift() {
  const result = await pool.query(
    `
      SELECT shift
      FROM work_schedule
      WHERE work_date = (NOW() AT TIME ZONE $1)::date
    `,
    [APP_TIMEZONE]
  );

  return result.rows.length > 0 ? result.rows[0].shift : null;
}

async function getTomorrowShift() {
  const result = await pool.query(
    `
      SELECT shift
      FROM work_schedule
      WHERE work_date = ((NOW() AT TIME ZONE $1)::date + 1)
    `,
    [APP_TIMEZONE]
  );

  return result.rows.length > 0 ? result.rows[0].shift : null;
}

async function getCurrentMonthWorkSchedule(year, month) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    const now = new Date();
    year = now.getFullYear();
    month = now.getMonth() + 1;
  }

  const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
  const result = await pool.query(
    `
      SELECT *
      FROM work_schedule
      WHERE work_date >= $1
        AND work_date < ($1::date + INTERVAL '1 month')
      ORDER BY work_date
    `,
    [startDate]
  );

  return result.rows;
}

async function saveChatMessage(sessionId, role, content) {
  await pool.query(
    `
      INSERT INTO chat_messages (session_id, role, content)
      VALUES ($1, $2, $3)
    `,
    [sessionId, role, content]
  );
}

async function getChatHistory(sessionId, limit = 20) {
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 20));
  const result = await pool.query(
    `
      SELECT role, content
      FROM (
        SELECT id, role, content
        FROM chat_messages
        WHERE session_id = $1
        ORDER BY id DESC
        LIMIT $2
      ) recent
      ORDER BY id ASC
    `,
    [sessionId, safeLimit]
  );
  return result.rows;
}

async function clearChatHistory(sessionId) {
  await pool.query(
    `
      DELETE FROM chat_messages
      WHERE session_id = $1
    `,
    [sessionId]
  );
}

// ลบประวัติแชทที่เก่ากว่าจำนวนวันที่กำหนด (คืนจำนวนแถวที่ลบ)
async function deleteOldChatMessages(days = 30) {
  const result = await pool.query(
    `
      DELETE FROM chat_messages
      WHERE created_at < NOW() - make_interval(days => $1::int)
    `,
    [days]
  );
  return result.rowCount || 0;
}

module.exports = {
  initDb,
  loadMemory,
  saveMemory,
  deleteAllMemories,
  deleteMemoriesByKeyword,
  upsertWorkScheduleEntry,
  getAllWorkSchedule,
  getCurrentMonthWorkSchedule,
  getTodayShift,
  getTomorrowShift,
  deleteWorkScheduleEntry,
  upsertCaregiverHoliday,
  deleteCaregiverHolidayByDate,
  getAllCaregiverHolidays,
  getCaregiverHolidaysPaged,
  getCaregiverHolidaysByMonth,
  getMemoriesPaged,
  deleteMemoryById,
  updateMemory,
  getWorkSchedulePaged,
  saveChatMessage,
  getChatHistory,
  clearChatHistory,
  deleteOldChatMessages
};
