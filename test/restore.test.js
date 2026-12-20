"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const Arcade = require("../engine");
const app = fs.readFileSync(require.resolve("../app.js"), "utf8");

// Exercise the real restore handlers before the puzzle fetch finishes.
function start(code, saved = { wins: [0], writes: 0 }, locks, dayNumber = () => 3) {
  const url = new URL("https://example.org/patch-arcade/?p=1#sync=" + code);
  const elements = {};
  const el = id => elements[id] ??= { focus() {}, showModal() { this.open = true; } };
  const { winDaily, renderStreak } = vm.runInNewContext(app + `
    function winDaily() {
      puzzle = { code: ["bug"], line: 1 };
      dailyMode = true;
      key = "day:" + today + ":test.js";
      state = Arcade.round([], puzzle);
      render = renderStreak;
      return choose(1);
    }
    ({ winDaily, renderStreak });
  `, {
    Arcade: { ...Arcade, dayNumber },
    URL, crypto, navigator: { locks }, location: url,
    history: { replaceState: (_, title, next) => { url.href = next.href; } },
    window: { addEventListener() {} },
    document: { getElementById: el, addEventListener() {} },
    fetch: () => new Promise(() => {}),
    localStorage: {
      getItem: key => JSON.stringify(key === "pa1:wins" ? saved.wins : saved.restored),
      setItem(key, data) {
        if (key.startsWith("pa1:day:")) return;
        if (saved.blocked === key) throw new Error("Storage unavailable");
        if (key === "pa1:restored") {
          saved.restored = JSON.parse(data);
          return;
        }
        assert.equal(key, "pa1:wins");
        saved.beforeWrite?.();
        saved.wins = JSON.parse(data);
        saved.writes++;
      }
    }
  });
  el("code").contains = () => false;
  el("result").scrollIntoView = () => {};
  return { el, saved, url, winDaily, renderStreak };
}

test("preview keeps new wins from another tab until confirmation", async () => {
  const { code, key } = await Arcade.encryptWins(new Set([0, 1, 2]), 3);
  const { el, saved, url } = start(code);
  el("recovery-key").value = key;
  await el("restore").onsubmit({ preventDefault() {} });
  assert.equal(url.href, "https://example.org/patch-arcade/?p=1");
  assert.equal(saved.writes, 0);
  assert.equal(el("transfer").open, true);
  assert.match(el("transfer-status").textContent, /2 new daily wins/);
  saved.wins.push(3); // A different tab wins while the preview is open.
  el("confirm-restore").onclick();
  assert.equal(saved.writes, 1);
  assert.deepEqual(saved.wins.sort(), [0, 1, 2, 3]);
  assert.equal(el("streak").textContent, "4 day streak");
  el("backup-code").value = code;
  el("recovery-key").value = key;
  await el("restore").onsubmit({ preventDefault() {} });
  assert.equal(el("restore-preview").hidden, true);
  assert.equal(saved.writes, 1);
});

test("reject plaintext links and pasted backups even with a recovery key", async () => {
  const { el, saved } = start("v1.0-2");
  assert.match(el("transfer-status").textContent, /no longer supported/);
  const { key } = await Arcade.encryptWins(new Set([1]), 3);
  for (const value of ["v1.0-2", "https://example.org/#sync=v1.0-2", "#sync=v1.0-2"]) {
    el("backup-code").value = value;
    el("recovery-key").value = key;
    await el("restore").onsubmit({ preventDefault() {} });
    assert.equal(el("confirm-restore").onclick, null);
    assert.equal(el("restore-preview").hidden, true);
    assert.equal(saved.writes, 0);
  }
});

test("invalid and oversized restore links leave saved wins alone", () => {
  for (const code of ["bad", "v2.0-4", "v2." + "a".repeat(1000)]) {
    const { el, saved } = start(code);
    assert.equal(el("restore-preview").hidden, true);
    assert.match(el("transfer-status").textContent, /Invalid/);
    assert.equal(saved.writes, 0);
  }
});

test("the link alone cannot preview encrypted days and closing clears both keys", async () => {
  const source = start("");
  source.saved.wins.push(1, 2);
  await source.el("create-backup").onclick();
  const link = new URL(source.el("export-code").value);
  const key = source.el("export-key").value;
  assert.match(link.hash, /^#sync=v2\./);
  assert.equal(link.search, "");
  assert.ok(!link.href.includes(key));
  source.el("transfer").onclose();
  assert.equal(source.el("export-key").value, "");

  const { el, saved, url } = start(link.hash.slice(6));
  assert.equal(url.hash, "");
  assert.match(el("transfer-status").textContent, /Enter the recovery key/);
  assert.equal(el("confirm-restore").onclick, null);
  const submit = () => el("restore").onsubmit({ preventDefault() {} });
  el("recovery-key").value = "incorrect";
  await submit();
  assert.equal(el("restore-preview").hidden, true);
  assert.equal(saved.writes, 0);
  el("recovery-key").value = key;
  await submit();
  assert.equal(el("recovery-key").value, "");
  assert.match(el("transfer-status").textContent, /2 new daily wins/);
  assert.equal(saved.writes, 0);
  el("confirm-restore").onclick();
  assert.deepEqual(saved.wins, [0, 1, 2]);
  assert.equal(saved.writes, 1);
});

test("closing during decryption discards the pending restore", async () => {
  const { code, key } = await Arcade.encryptWins(new Set([1]), 3);
  const { el, saved } = start(code);
  el("recovery-key").value = key;
  const pending = el("restore").onsubmit({ preventDefault() {} });
  el("transfer").onclose();
  await pending;
  assert.equal(el("recovery-key").value, "");
  assert.equal(el("confirm-restore").onclick, null);
  assert.equal(saved.writes, 0);
});

async function preview(backup, saved, locks) {
  const { el } = start(backup.code, saved, locks);
  el("recovery-key").value = backup.key;
  await el("restore").onsubmit({ preventDefault() {} });
  return el;
}

test("confirm once across tabs, reject replay after reload and allow a new export", async () => {
  const backup = await Arcade.encryptWins(new Set([1]), 3);
  const saved = { wins: [0], writes: 0 };
  let queue = Promise.resolve();
  const locks = { request: (name, save) => queue = queue.then(save) };
  const a = await preview(backup, saved, locks);
  const b = await preview(backup, saved, locks);
  assert.equal(saved.restored, undefined);
  await Promise.all([a("confirm-restore").onclick(), b("confirm-restore").onclick()]);
  assert.equal(saved.writes, 1);
  assert.match(b("transfer-status").textContent, /already been restored/);
  assert.deepEqual(saved.restored, [backup.code.slice(3, 19)]);

  saved.wins = [0]; // Prove the receipt blocks replay independently of set union.
  const replay = await preview(backup, saved);
  assert.equal(replay("confirm-restore").onclick, null);
  assert.match(replay("transfer-status").textContent, /already been restored/);
  const fresh = await preview(await Arcade.encryptWins(new Set([1]), 3), saved);
  await fresh("confirm-restore").onclick();
  assert.deepEqual(saved.wins, [0, 1]);
});

test("cancel, duplicate days and failed writes do not consume a backup", async () => {
  const backup = await Arcade.encryptWins(new Set([1]), 3);
  const saved = { wins: [0], writes: 0 };
  const canceled = await preview(backup, saved);
  canceled("transfer").onclose();
  assert.equal(saved.restored, undefined);
  saved.wins.push(1);
  const duplicate = await preview(backup, saved);
  assert.equal(duplicate("confirm-restore").onclick, null);
  assert.equal(saved.restored, undefined);
  saved.wins.pop();
  saved.blocked = "pa1:wins";
  const failed = await preview(backup, saved);
  await failed("confirm-restore").onclick();
  assert.equal(saved.restored, undefined);
  assert.deepEqual(saved.wins, [0]);
  saved.blocked = "pa1:restored";
  const retry = await preview(backup, saved);
  await retry("confirm-restore").onclick();
  assert.deepEqual(saved.wins, [0, 1]);
  assert.match(retry("transfer-status").textContent, /couldn’t mark/);
});

test("a daily win and a concurrent restore preserve all four days after reload", async () => {
  const saved = { wins: [0], writes: 0 };
  const held = new Set();
  const locks = {
    async request(name, save) {
      if (held.has(name)) await Promise.resolve();
      held.add(name);
      try { return save(); } finally { held.delete(name); }
    }
  };
  const daily = start("", saved, locks);
  const backup = await Arcade.encryptWins(new Set([1, 2]), 3);
  const restore = await preview(backup, saved, locks);
  let confirmation;
  // Interrupt the daily read-modify-write just before storage receives the new array.
  saved.beforeWrite = () => {
    delete saved.beforeWrite;
    confirmation = restore("confirm-restore").onclick();
  };
  await daily.winDaily();
  await confirmation;
  assert.equal(saved.restored.length, 1);
  const reloaded = start("", saved);
  reloaded.renderStreak();
  assert.equal(reloaded.el("streak").textContent, "4 day streak");
  assert.deepEqual(saved.wins.sort(), [0, 1, 2, 3]);
});

test("a tab opened before midnight exports a later win from another tab", async () => {
  let day = 2;
  const saved = { wins: [0, 1, 2], writes: 0 };
  const stale = start("", saved, undefined, () => day);
  const target = start("", { wins: [], writes: 0 }, undefined, () => day);
  day++;
  await start("", saved, undefined, () => day).winDaily();
  await stale.el("create-backup").onclick();

  target.el("backup-code").value = stale.el("export-code").value;
  target.el("recovery-key").value = stale.el("export-key").value;
  await target.el("restore").onsubmit({ preventDefault() {} });
  assert.equal(target.el("restore-preview").hidden, false);
  await target.el("confirm-restore").onclick();
  assert.deepEqual(target.saved.wins, [0, 1, 2, 3]);
});
