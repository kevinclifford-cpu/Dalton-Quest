const API_URL = "https://script.google.com/macros/s/AKfycbwfum4PV4qP0o0D0PQrjTC3UoRp4Iw7vrKybYrgdf4xut_C-LeMhrME6L5t7MieRnT5/exec";

async function hashPin(pin) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(pin));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

async function loadCloudSave(studentId, pin) {
  const pinHash = await hashPin(pin);
  const url = `${API_URL}?action=load&studentId=${encodeURIComponent(studentId)}&pinHash=${pinHash}`;
  const res = await fetch(url);
  return await res.json();
}

async function syncCloudSave(payload) {
  const pinHash = await hashPin(payload.pin);
  const res = await fetch(API_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({
      action: "sync",
      studentId: payload.studentId,
      pinHash,
      heroName: payload.heroName,
      period: payload.period,
      isTeacher: Boolean(payload.isTeacher),
      charClass: payload.charClass,
      gender: payload.gender,
      xpDelta: Number(payload.xpDelta || 0),
      goldDelta: Number(payload.goldDelta || 0),
      gameState: payload.gameState || {},
      clearNotice: Boolean(payload.clearNotice)
    })
  });
  return await res.json();
}

async function fetchQuizzes() {
  const res = await fetch(`${API_URL}?action=quizzes`);
  const data = await res.json();
  return data.quizzes || [];
}

async function fetchLeaderboard(period = "") {
  const q = period ? `&period=${encodeURIComponent(period)}` : "";
  const res = await fetch(`${API_URL}?action=leaderboard${q}`);
  const data = await res.json();
  return data.leaderboard || [];
}

async function checkTreasureCode(code) {
  const res = await fetch(API_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action: "checkCode", code })
  });
  return await res.json();
}

async function logMistake(payload) {
  try {
    await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "logMistake", ...payload })
    });
  } catch (e) {
    console.warn("Mistake log skipped (offline):", e);
  }
}
