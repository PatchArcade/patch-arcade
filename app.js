"use strict";

const el = id => document.getElementById(id);
const languages = { py: "Python", js: "JavaScript", sql: "SQL" };
const pad = n => String(n).padStart(3, "0");
const today = Arcade.dayNumber();
let wins = readWins();
const rules = el("rules");
const cache = new Map();
let puzzles, daily, index, puzzle, state, dailyMode, key;

function read(id) {
  try {
    const data = JSON.parse(localStorage.getItem("pa1:" + id));
    if (Array.isArray(data)) return data;
  } catch { /* Storage may be blocked in private browsing. */ }
  return [];
}

function readWins() {
  return new Set(read("wins").filter(Number.isInteger));
}

function persist(id, data) {
  try {
    localStorage.setItem("pa1:" + id, JSON.stringify(data));
    return true;
  } catch {
    el("notice").textContent = "Storage is unavailable. Progress lasts until you close this page.";
    return false;
  }
}

// Only create text nodes and spans. A puzzle never becomes HTML or executable code.
function highlight(target, source) {
  const tokens = /('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|\b(?:const|let|function|return|def|if|for|in|of|None|True|False|true|false|is|not|SELECT|FROM|WHERE|ORDER|BY|DESC|ASC|LEFT|JOIN|ON|GROUP|AS|AND|OR|LIKE|NULL|LIMIT|DISTINCT|IN|IS|HAVING)\b|\b\d+(?:\.\d+)?\b|[A-Za-z_]\w*(?=\())/g;
  source.split(tokens).forEach((part, i) => {
    if (i % 2 === 0) return target.append(part);
    const span = document.createElement("span");
    span.className = /^['"]/.test(part) ? "string" : /^\d/.test(part) ? "digit" :
      /^(?:[a-zA-Z_]\w*)$/.test(part) && source.includes(part + "(") ? "fn" : "kw";
    span.textContent = part;
    target.append(span);
  });
}

function openPuzzle(id, mode) {
  index = id;
  dailyMode = mode;
  puzzle = puzzles[id];
  key = (mode ? "day:" + today : "practice") + ":" + puzzle.file;
  state = Arcade.round(cache.get(key) || read(key), puzzle);
  const date = new Date().toLocaleDateString("en-GB", {
    day: "numeric", month: "short", year: "numeric", timeZone: "UTC"
  });
  el("date").textContent = mode ? "DAILY PUZZLE  /  " + date.toUpperCase() : "PRACTICE MODE";
  el("title").textContent = puzzle.title;
  el("number").textContent = "#" + pad(id + 1);
  el("goal").textContent = puzzle.goal;
  el("file").textContent = puzzle.file;
  el("lang").textContent = languages[puzzle.file.split(".").pop()];
  el("fix").textContent = puzzle.fix.trim();
  el("why").textContent = puzzle.why;
  el("notice").textContent = "";
  el("daily").hidden = mode;
  el("practice").textContent = mode ? "Practice mode →" : "Shuffle ↻";
  el("game").setAttribute("aria-busy", "false");
  el("code").replaceChildren();
  puzzle.code.forEach((source, i) => {
    const n = i + 1;
    const btn = document.createElement("button");
    btn.className = source.trim() ? "line" : "line blank";
    const num = document.createElement("span");
    num.className = "num";
    num.textContent = n;
    const code = document.createElement("code");
    highlight(code, source);
    btn.append(num, code);
    btn.onclick = () => choose(n);
    el("code").append(btn);
  });
  render();
}

// All writers of pa1:wins must read, merge and persist under the same lock.
async function withWinsLock(save) {
  const locks = globalThis.navigator?.locks;
  return locks ? locks.request("pa1:restore", save) : save();
}

async function choose(n) {
  if (state.done || !puzzle.code[n - 1]?.trim() || state.guesses.includes(n)) return;
  const hadFocus = el("code").contains(document.activeElement);
  state = Arcade.round([...state.guesses, n], puzzle);
  cache.set(key, state.guesses);
  persist(key, state.guesses);
  const wonDaily = state.won && dailyMode;
  if (wonDaily) wins.add(today);
  render();
  if (state.done) {
    el("result").scrollIntoView({ block: "nearest" });
    if (hadFocus) el("share").focus({ preventScroll: true });
  } else if (hadFocus) {
    el("code").querySelector(":enabled")?.focus({ preventScroll: true });
  }
  if (wonDaily) {
    try {
      await withWinsLock(() => {
        wins = Arcade.mergeWins(wins, readWins());
        persist("wins", [...wins]);
        renderStreak();
      });
    } catch {
      el("notice").textContent = "Couldn’t save this daily win. Back up your streak before closing the page.";
    }
  }
}

function render() {
  const { guesses, won, done, lives } = state;
  renderStreak();
  el("lives").setAttribute("aria-label", lives + " of 3 hearts left");
  el("lives").replaceChildren();
  for (let i = 0; i < 3; i++) {
    const ns = "http://www.w3.org/2000/svg";
    const heart = document.createElementNS(ns, "svg");
    heart.setAttribute("viewBox", "0 0 22 20");
    const shape = document.createElementNS(ns, "path");
    shape.setAttribute("d", "M1 4h3V1h5v3h4V1h5v3h3v7h-3v3h-3v2h-2v3H9v-3H7v-2H4v-3H1Z");
    if (i < lives) shape.setAttribute("class", "on");
    shape.setAttribute("stroke-width", "1.7");
    heart.append(shape);
    el("lives").append(heart);
  }
  [...el("code").children].forEach((btn, i) => {
    const n = i + 1;
    const correct = done && n === puzzle.line;
    const wrong = !correct && guesses.includes(n);
    btn.disabled = done || wrong || !puzzle.code[i].trim();
    btn.classList.toggle("bad", wrong);
    btn.classList.toggle("good", correct);
    btn.querySelector(".num").textContent = correct ? "✓" : wrong ? "×" : n;
    btn.setAttribute("aria-label", "Line " + n + (correct ? ", bug found" : wrong ? ", incorrect" : "") + ". " + puzzle.code[i]);
  });
  const message = el("message");
  message.className = won ? "win" : guesses.length ? "miss" : "";
  message.textContent = done ? (won ? "Bug found! " : "Out of hearts. ") + "Here’s the fix for line " + puzzle.line + "." :
    guesses.length ? "Line " + guesses.at(-1) + " is fine. " + lives + (lives === 1 ? " try left." : " tries left.") :
    "Tap the buggy line or press its number.";
  document.querySelector(".instruction").textContent = done ? "ROUND OVER" : "SELECT A LINE";
  el("result").hidden = !done;
}

function switchTo(id, mode) {
  const url = new URL(location.href);
  url.search = mode ? "" : "?p=" + (id + 1);
  if (location.protocol !== "file:") history.replaceState(null, "", url);
  openPuzzle(id, mode);
  window.scrollTo(0, 0);
}

function renderStreak() {
  el("streak").textContent = Arcade.streak(today, wins) + " day streak";
}

const transfer = el("transfer");
const backupCode = el("backup-code");
const transferStatus = el("transfer-status");
const offline = location.protocol === "file:";
if (offline) el("copy-backup").textContent = "Copy restore code";

const recoveryKey = el("recovery-key");
let transferVersion = 0;

function clearTransfer() {
  transferVersion++;
  recoveryKey.value = "";
  el("export-key").value = "";
  el("export-code").value = "";
  el("export-fields").hidden = true;
  el("restore").hidden = false;
  el("create-backup").hidden = false;
  el("confirm-restore").onclick = null;
  backupCode.value = "";
}

transfer.onclose = clearTransfer;

function showBackupOptions(message = "") {
  clearTransfer();
  transferStatus.textContent = message;
  el("backup-options").hidden = false;
  el("restore-preview").hidden = true;
}

const alreadyRestored = "This backup has already been restored in this browser.";

function saveRestore(imported, id) {
  // Recheck both records in case another tab confirmed while the preview was open.
  const used = read("restored");
  const current = Arcade.mergeWins(wins, readWins());
  const merged = Arcade.mergeWins(current, imported);
  const added = merged.size - current.size;
  wins = current;
  if (used.includes(id)) return alreadyRestored;
  if (!added) return "All wins already saved.";
  if (!persist("wins", [...merged])) return "Couldn’t save wins. Check browser storage and try again.";
  wins = merged;
  if (!persist("restored", [...used, id])) {
    return "Wins saved, but this browser couldn’t mark the backup as used.";
  }
  return "Restored " + added + (added === 1 ? " daily win." : " daily wins.");
}

async function previewRestore(code) {
  const version = ++transferVersion;
  const restoreDay = Arcade.dayNumber();
  if (!Arcade.isEncryptedBackup(code, restoreDay)) {
    transferStatus.textContent = code.startsWith("v1.")
      ? "Unencrypted backups are no longer supported. Create a new backup in the original browser."
      : "Invalid backup. Your wins are unchanged.";
    return;
  }
  if (!globalThis.crypto?.subtle) {
    transferStatus.textContent = "Open the HTTPS site or offline edition to decrypt this backup.";
    return;
  }
  const key = recoveryKey.value.trim();
  if (!key) {
    transferStatus.textContent = "Enter the recovery key saved with this backup.";
    recoveryKey.focus();
    return;
  }
  const imported = await Arcade.decryptWins(code, key, restoreDay);
  if (version !== transferVersion) return;
  if (!imported?.size) {
    transferStatus.textContent = "Check the recovery key and backup. Your wins are unchanged.";
    return;
  }
  recoveryKey.value = "";
  // The authenticated random IV identifies this export without storing the link or key.
  const id = code.slice(3, 19);
  if (read("restored").includes(id)) {
    showBackupOptions(alreadyRestored);
    return;
  }
  const local = Arcade.mergeWins(wins, readWins());
  const count = Arcade.mergeWins(local, imported).size - local.size;
  if (!count) {
    transferStatus.textContent = "All wins already saved.";
    return;
  }
  clearTransfer();
  el("backup-options").hidden = true;
  el("restore-preview").hidden = false;
  transferStatus.textContent = "Add " + count + (count === 1 ? " new daily win?" : " new daily wins?") +
    " Your existing wins will be kept.";
  el("cancel-restore").focus();
  const preview = transferVersion;
  el("confirm-restore").onclick = async () => {
    el("confirm-restore").onclick = null;
    const save = () => {
      if (preview !== transferVersion || !transfer.open) return;
      const message = saveRestore(imported, id);
      renderStreak();
      showBackupOptions(message);
      backupCode.focus();
    };
    try {
      await withWinsLock(save);
    } catch {
      if (preview === transferVersion) showBackupOptions("Couldn’t finish the restore. Please try again.");
    }
  };
}

function restoreFromHash() {
  if (!location.hash.startsWith("#sync=")) return;
  const code = location.hash.slice(6);
  const url = new URL(location.href);
  url.hash = "";
  history.replaceState(null, "", url);
  showBackupOptions();
  if (!transfer.open) transfer.showModal();
  if (Arcade.isEncryptedBackup(code, Arcade.dayNumber())) backupCode.value = code;
  previewRestore(code);
}

el("backup").onclick = () => {
  showBackupOptions();
  transfer.showModal();
};

el("create-backup").onclick = async () => {
  const savedWins = Arcade.mergeWins(wins, readWins());
  if (!savedWins.size) {
    transferStatus.textContent = "Win a daily puzzle to create your first backup.";
    return;
  }
  const version = ++transferVersion;
  try {
    const { code, key } = await Arcade.encryptWins(savedWins, Arcade.dayNumber());
    if (version !== transferVersion) return;
    const url = new URL(location.href);
    url.search = "";
    url.hash = "sync=" + code;
    el("export-code").value = offline ? code : url.href;
    el("export-key").value = key;
    el("export-fields").hidden = false;
    el("restore").hidden = true;
    el("create-backup").hidden = true;
    transferStatus.textContent = "Save both items before closing.";
    el("copy-backup").focus();
  } catch {
    if (version === transferVersion) transferStatus.textContent = "Encryption unavailable. Try the HTTPS site or offline edition.";
  }
};

async function copyField(field, message) {
  try {
    await navigator.clipboard.writeText(field.value);
    transferStatus.textContent = message;
  } catch {
    field.focus();
    field.select();
    transferStatus.textContent = "Copy the selected text manually.";
  }
}

el("copy-backup").onclick = () => copyField(el("export-code"), offline ? "Restore code copied." : "Restore link copied.");
el("copy-key").onclick = () => copyField(el("export-key"), "Recovery key copied. Save it separately.");

el("restore").onsubmit = event => {
  event.preventDefault();
  const value = backupCode.value.trim();
  const link = /^(?:https?:\/\/[^#\s]+)?#sync=(.*)$/.exec(value);
  return previewRestore(link ? link[1] : value);
};
window.addEventListener("hashchange", restoreFromHash);
restoreFromHash();

function challengeLink() {
  const base = location.protocol === "file:" ? "https://patcharcade.github.io/patch-arcade/" : location.href;
  const url = new URL(base);
  url.hash = "";
  url.search = "?p=" + (index + 1);
  return url.href;
}

async function copyResult() {
  const result = Arcade.summary("#" + pad(index + 1), state, challengeLink());
  try {
    await navigator.clipboard.writeText(result);
    el("notice").textContent = "Copied! Your result and challenge link are ready to share.";
  } catch {
    el("notice").textContent = result;
  }
}

function saveCard() {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#201b35";
  ctx.fillRect(0, 0, 1200, 630);
  ctx.fillStyle = "#423a61";
  for (let x = 20; x < 1200; x += 30) for (let y = 20; y < 630; y += 30) ctx.fillRect(x, y, 3, 3);
  ctx.fillStyle = "#d6ff67";
  ctx.font = "bold 36px monospace";
  ctx.fillText("PATCH ARCADE   /   #" + pad(index + 1) + "   /   " + el("lang").textContent, 78, 100);
  ctx.fillStyle = "#fff";
  ctx.font = "bold 94px sans-serif";
  ctx.fillText(state.won ? "Bug caught!" : "Bug escaped!", 72, 246);
  ctx.drawImage(document.querySelector(".scene .bug"), 802, 165, 300, 253);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i >= state.guesses.length ? "#50486d" :
      state.won && i === state.guesses.length - 1 ? "#d6ff67" : "#ff607e";
    ctx.fillRect(80 + i * 102, 310, 80, 80);
  }
  ctx.fillStyle = "#fff";
  ctx.font = "bold 46px monospace";
  ctx.fillText((state.won ? state.guesses.length : "X") + "/3", 420, 367);
  ctx.font = "bold 38px sans-serif";
  ctx.fillText("Can you spot the broken line?", 78, 498);
  ctx.fillStyle = "#d6ff67";
  ctx.font = "30px monospace";
  ctx.fillText(challengeLink().replace(/^https?:\/\//, ""), 78, 555, 1040);
  const download = el("download");
  download.download = "patch-arcade-" + pad(index + 1) + ".png";
  el("preview").alt = "Patch Arcade #" + pad(index + 1) + ". " +
    (state.won ? "Solved in " + state.guesses.length + " of 3 tries." : "Out of tries.");
  el("preview").src = download.href = canvas.toDataURL("image/png");
  el("card").showModal();
}

el("help").onclick = () => rules.showModal();
el("share").onclick = copyResult;
el("save").onclick = saveCard;
el("daily").onclick = () => switchTo(daily, true);
el("next").onclick = () => switchTo((index + 1) % puzzles.length, false);
el("practice").onclick = () => switchTo((index + 1 + Math.floor(Math.random() * (puzzles.length - 1))) % puzzles.length, false);
document.addEventListener("keydown", event => {
  if (!puzzle) return;
  const action = Arcade.shortcut(event, { dailyMode, dialogOpen: !!document.querySelector("dialog[open]") });
  if (action?.line) choose(action.line);
  else if (action?.daily) el("daily").click();
});

function init(data) {
  puzzles = data;
  daily = Arcade.dailyIndex(today, puzzles.length);
  const id = Number(new URLSearchParams(location.search).get("p")) - 1;
  const shared = Number.isInteger(id) && id >= 0 && id < puzzles.length;
  openPuzzle(shared ? id : daily, !shared || id === daily);
}

if (typeof bundledPuzzles !== "undefined") init(bundledPuzzles);
// Revalidate the puzzle list so newly published challenge links work in returning browsers.
else fetch("puzzles.json", { cache: "no-cache" }).then(res => {
  if (!res.ok) throw new Error("Puzzle list unavailable");
  return res.json();
}).then(init).catch(() => {
  el("title").textContent = "Couldn’t load the puzzles";
  el("goal").textContent = "Refresh to retry, or download the offline edition from GitHub Releases.";
  el("practice").hidden = true;
  el("game").setAttribute("aria-busy", "false");
});
