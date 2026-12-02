const axios = require("axios");

const CHANNEL_ACCESS_TOKEN = process.env.LINE_CHANNEL_ACCESS_TOKEN;
if (!CHANNEL_ACCESS_TOKEN) {
  throw new Error("LINE_CHANNEL_ACCESS_TOKEN environment variable is required");
}

function createHeaders() {
  return {
    Authorization: `Bearer ${CHANNEL_ACCESS_TOKEN}`,
    "Content-Type": "application/json"
  };
}

async function replyText(replyToken, text) {
  await axios.post(
    "https://api.line.me/v2/bot/message/reply",
    {
      replyToken,
      messages: [
        {
          type: "text",
          text
        }
      ]
    },
    {
      headers: createHeaders()
    }
  );
}

async function pushText(to, text) {
  await axios.post(
    "https://api.line.me/v2/bot/message/push",
    {
      to,
      messages: [
        {
          type: "text",
          text: text.substring(0, 4000)
        }
      ]
    },
    {
      headers: createHeaders()
    }
  );
}

// ส่งข้อความพร้อมปุ่ม quick reply (LINE จำกัด 13 ปุ่ม, label ไม่เกิน 20 ตัวอักษร) ค่ะ
async function replyQuickReply(replyToken, text, items) {
  const list = Array.isArray(items) ? items : [];
  await axios.post(
    "https://api.line.me/v2/bot/message/reply",
    {
      replyToken,
      messages: [
        {
          type: "text",
          text: String(text).substring(0, 4000),
          quickReply: {
            items: list.slice(0, 13).map((item) => ({
              type: "action",
              action: {
                type: "message",
                label: String(item.label).substring(0, 20),
                text: String(item.text)
              }
            }))
          }
        }
      ]
    },
    {
      headers: createHeaders()
    }
  );
}

// ส่ง Flex message (เตรียมไว้ให้ Task ถัดไป, /เวร ตอนนี้ใช้ quick reply อย่างเดียวค่ะ)
async function replyFlex(replyToken, altText, contents) {
  await axios.post(
    "https://api.line.me/v2/bot/message/reply",
    {
      replyToken,
      messages: [
        {
          type: "flex",
          altText: String(altText).substring(0, 400),
          contents
        }
      ]
    },
    {
      headers: createHeaders()
    }
  );
}

module.exports = {
  replyText,
  pushText,
  replyQuickReply,
  replyFlex
};
