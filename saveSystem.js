const API_URL = "https://script.google.com/macros/s/AKfycbwfum4PV4qP0o0D0PQrjTC3UoRp4Iw7vrKybYrgdf4xut_C-LeMhrME6L5t7MieRnT5/exec";

// Hashes the student's 4-digit PIN in the browser before sending
async function hashPin(pin) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(pin));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

// 1. Load save when student logs in on any device
async function loadCloudSave(studentId, pin) {
  const pinHash = await hashPin(pin);
  const url = `${API_URL}?action=load&studentId=${encodeURIComponent(studentId)}&pinHash=${pinHash}`;
  
  const res = await fetch(url);
  const data = await res.json();
  return data; // Returns { status: 'ok', save: {...} } or { status: 'not_found' }
}

// 2. Save progress after a quiz, chest pickup, or teacher unlock code
async function syncCloudSave(studentId, pin, heroName, level, xp, gameState) {
  const pinHash = await hashPin(pin);
  
  const res = await fetch(API_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({
      studentId,
      pinHash,
      heroName,
      level,
      xp,
      gameState // e.g., { inventory: ["Iron Sword"], unlockedZones: ["Forest"] }
    })
  });
  return await res.json();
}

// 3. Fetch live top 10 class rankings for an in-game tavern board or HUD
async function fetchLeaderboard() {
  const res = await fetch(`${API_URL}?action=leaderboard`);
  const data = await res.json();
  return data.leaderboard || [];
}
