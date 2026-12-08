export async function pushLineMessage(
  channelAccessToken: string,
  targetId: string,
  text: string
): Promise<{ ok: boolean; error?: string }> {
  const token = channelAccessToken.trim();
  const to = targetId.trim();

  if (!token || !to) {
    return {
      ok: false,
      error: "กรุณาตั้งค่า LINE Channel Access Token และ User/Group ID ก่อน",
    };
  }

  try {
    const res = await fetch("https://api.line.me/v2/bot/message/push", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        to,
        messages: [{ type: "text", text: text.slice(0, 4800) }],
      }),
    });

    if (!res.ok) {
      const errBody = await res.text();
      return {
        ok: false,
        error: `LINE API ตอบกลับ ${res.status}: ${errBody.slice(0, 160)}`,
      };
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "เชื่อมต่อ LINE Messaging API ไม่สำเร็จ",
    };
  }
}
