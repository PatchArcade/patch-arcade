"use strict";

const Arcade = (() => {
  const day = 86400000;
  const start = Date.UTC(2026, 11, 17);

  function dayNumber(time = Date.now()) {
    return Math.floor((time - start) / day);
  }

  function dailyIndex(date, count) {
    return ((date % count) + count) % count;
  }

  function round(guesses, puzzle) {
    const valid = [];
    for (const line of Array.isArray(guesses) ? guesses : []) {
      if (!Number.isInteger(line) || !puzzle.code[line - 1]?.trim() || valid.includes(line)) continue;
      valid.push(line);
      if (line === puzzle.line || valid.length === 3) break;
    }
    const won = valid.includes(puzzle.line);
    return { guesses: valid, won, done: won || valid.length === 3,
      lives: 3 - valid.length + Number(won) };
  }

  function streak(today, wins) {
    const last = wins.has(today) ? today : today - 1;
    let n = 0;
    while (wins.has(last - n)) n++;
    return n;
  }

  // Internal plaintext format inside the authenticated envelope. Never import it directly.
  function encodeWins(wins, today = dayNumber()) {
    const days = [...wins].filter(n => Number.isInteger(n) && n >= 0 && n <= today)
      .sort((a, b) => a - b);
    const parts = ["v1"];
    for (let i = 0; i < days.length; i++) {
      const first = days[i];
      while (days[i + 1] === days[i] + 1) i++;
      parts.push(first.toString(36) + (days[i] === first ? "" : "-" + days[i].toString(36)));
    }
    return parts.join(".");
  }

  function maxCodeLength(today) {
    return 2 + (today + 1) * (1 + today.toString(36).length);
  }

  function decodeWins(code, today = dayNumber()) {
    // Bound input before splitting. No valid history needs more than one entry per day.
    if (typeof code !== "string" || code.length > maxCodeLength(today)) return null;
    const [version, ...ranges] = code.split(".");
    if (version !== "v1") return null;
    const days = new Set();
    let previous = -2;
    for (const range of ranges) {
      const match = /^(0|[1-9a-z][0-9a-z]*)(?:-([1-9a-z][0-9a-z]*))?$/.exec(range);
      if (!match) return null;
      const first = parseInt(match[1], 36);
      const last = match[2] ? parseInt(match[2], 36) : first;
      if (first <= previous + 1 || last > today || (match[2] && last <= first)) return null;
      for (let n = first; n <= last; n++) days.add(n);
      previous = last;
    }
    return days;
  }

  function base64url(bytes) {
    return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  }

  function unpack(text) {
    const bytes = Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), c => c.charCodeAt(0));
    if (base64url(bytes) !== text) throw new Error("Invalid encoding");
    return bytes;
  }

  // Each v2 backup has its own key. Only the IV and authenticated ciphertext travel in the link.
  async function encryptWins(wins, today = dayNumber()) {
    const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 128 }, true, ["encrypt"]);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = new TextEncoder().encode(encodeWins(wins, today));
    const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, data);
    const raw = await crypto.subtle.exportKey("raw", key);
    return { code: "v2." + base64url(iv) + base64url(new Uint8Array(encrypted)), key: base64url(new Uint8Array(raw)) };
  }

  function isEncryptedBackup(code, today = dayNumber()) {
    // 12-byte IV, 16-byte authentication tag and the bounded range payload.
    const max = 3 + Math.ceil((28 + maxCodeLength(today)) * 4 / 3);
    return typeof code === "string" && code.length <= max && /^v2\.[A-Za-z0-9_-]{40,}$/.test(code);
  }

  async function decryptWins(code, recoveryKey, today = dayNumber()) {
    if (!isEncryptedBackup(code, today) || typeof recoveryKey !== "string" || recoveryKey.length !== 22) return null;
    try {
      const key = await crypto.subtle.importKey("raw", unpack(recoveryKey), "AES-GCM", false, ["decrypt"]);
      const iv = unpack(code.slice(3, 19));
      const data = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, unpack(code.slice(19)));
      return decodeWins(new TextDecoder().decode(data), today);
    } catch {
      return null;
    }
  }

  function mergeWins(local, imported) {
    return new Set([...local, ...imported]);
  }

  function summary(label, state, url) {
    const squares = state.guesses.map((_, i) => state.won && i === state.guesses.length - 1 ? "🟩" : "🟥");
    return "Patch Arcade " + label + "  " + (state.won ? state.guesses.length : "X") +
      "/3\n" + squares.join("") + "\nCan you spot the bug?\n" + url;
  }
  // Keyboard shortcuts: 1-9 picks a line, D returns from practice to the daily
  // puzzle. Ignored with Ctrl, Alt or Meta, on key repeat and while a dialog is
  // open; D is also ignored with Shift and during the daily puzzle.
  function shortcut(event, { dailyMode, dialogOpen }) {
    if (dialogOpen || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return null;
    if (/^[1-9]$/.test(event.key)) return { line: Number(event.key) };
    if (!dailyMode && !event.shiftKey && event.key.toLowerCase() === "d") return { daily: true };
    return null;
  }

  return { dayNumber, dailyIndex, round, streak, encodeWins, decodeWins, isEncryptedBackup, encryptWins, decryptWins, mergeWins, summary, shortcut };
})();
if (typeof module !== "undefined") module.exports = Arcade;
