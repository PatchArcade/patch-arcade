"use strict";
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const assert = require("node:assert/strict");
const { round, streak, encodeWins, decodeWins, encryptWins, decryptWins, mergeWins, summary, dailyIndex, dayNumber, shortcut } = require("../engine");
const puzzles = require("../puzzles.json");

test("every puzzle has a valid target and one-line patch", () => {
  assert.ok(puzzles.length > 1);
  assert.equal(new Set(puzzles.map(p => p.file)).size, puzzles.length);
  for (const p of puzzles) {
    assert.match(p.file, /^[a-z0-9_-]+\.(js|py|sql)$/);
    for (const field of [p.title, p.goal, p.why, p.fix]) assert.ok(field.trim(), p.file);
    assert.ok(p.code.length >= 3 && p.code.length <= 9, p.file);
    assert.ok(p.code.filter(s => s.trim()).length >= 3, p.file);
    for (const line of [...p.code, p.fix]) {
      assert.doesNotMatch(line, /[\r\n\t]/, p.file);
      assert.ok(line.length <= 56, p.file);
    }
    assert.ok(Number.isInteger(p.line) && p.code[p.line - 1]?.trim(), p.file);
    assert.notEqual(p.code[p.line - 1], p.fix, p.file);
    assert.equal(round([p.line], p).won, true);
  }
});

test("ignore duplicates, blanks and invalid guesses", () => {
  const p = { code: ["a", "b", "c", "", "d"], line: 3 };
  const s = round([0, 1, 1, 4, 10, -1, "2", null], p);
  assert.deepEqual(s, { guesses: [1], lives: 2, won: false, done: false });
  assert.deepEqual(round([1, 2, 3, 5], p), { guesses: [1, 2, 3], lives: 1, won: true, done: true });
  assert.deepEqual(round([1, 2, 5, 3], p), { guesses: [1, 2, 5], lives: 0, won: false, done: true });
});

test("UTC boundary, rollover and days before launch", () => {
  assert.equal(dayNumber(Date.parse("2026-12-17T23:59:59Z")), 0);
  assert.equal(dayNumber(Date.parse("2026-12-18T00:00:00Z")), 1);
  assert.equal(dailyIndex(-1, 30), 29);
  assert.equal(dailyIndex(30, 30), 0);
});

test("streak survives until a full day is missed", () => {
  const wins = new Set([1, 3, 4]);
  assert.equal(streak(4, wins), 2);
  assert.equal(streak(5, wins), 2);
  assert.equal(streak(6, wins), 0);
});

test("share the challenge without leaking the answer", () => {
  const p = puzzles[0];
  const message = summary("#001", round([2, p.line], p), "https://example.org/?p=1");
  assert.equal(message, "Patch Arcade #001  2/3\n🟥🟩\nCan you spot the bug?\nhttps://example.org/?p=1");
  assert.ok(!message.includes(p.fix));
  assert.match(summary("#001", round([1, 2, 4], p), "url"), /X\/3\n🟥🟥🟥/);
});

test("D returns from practice to the daily puzzle; number keys still pick lines", () => {
  const practice = { dailyMode: false, dialogOpen: false };
  const daily = { dailyMode: true, dialogOpen: false };
  const key = (key, extra = {}) => ({ key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false, ...extra });
  assert.deepEqual(shortcut(key("d"), practice), { daily: true });
  assert.deepEqual(shortcut(key("D"), practice), { daily: true }, "Caps Lock");
  assert.equal(shortcut(key("d"), daily), null, "does nothing during the daily puzzle");
  for (const mod of ["ctrlKey", "metaKey", "altKey", "shiftKey", "repeat"]) {
    assert.equal(shortcut(key("d", { [mod]: true }), practice), null, mod);
  }
  assert.equal(shortcut(key("d"), { dailyMode: false, dialogOpen: true }), null, "help dialog open");
  for (const state of [practice, daily]) {
    for (let n = 1; n <= 9; n++) assert.deepEqual(shortcut(key(String(n)), state), { line: n });
    assert.deepEqual(shortcut(key("3", { shiftKey: true }), state), { line: 3 }, "number keys unchanged");
    assert.equal(shortcut(key("3", { ctrlKey: true }), state), null);
    assert.equal(shortcut(key("3", { repeat: true }), state), null);
    assert.equal(shortcut(key("0"), state), null);
    assert.equal(shortcut(key("x"), state), null);
  }
  assert.equal(shortcut(key("2"), { dailyMode: true, dialogOpen: true }), null);
});

function load404() {
  const html = fs.readFileSync(path.join(__dirname, "..", "404.html"), "utf8");
  const match = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(match, "404.html includes inline script");
  const exports = vm.runInNewContext(
    match[1] + "\n;({ puzzle404, rootPath, playRound });",
    { console }
  );
  return { html, ...exports };
}

test("404 page resolves project subpaths and leaves progress untouched", () => {
  const { html, rootPath } = load404();
  assert.match(html, /<meta\s+name="robots"\s+content="noindex">/);
  assert.match(html, /id="daily-hero"[^>]*>Play Daily Puzzle/);
  assert.doesNotMatch(html, /\b(localStorage|sessionStorage|pa1:|innerHTML|onclick=)/);
  assert.equal(rootPath("/patch-arcade/foo/bar", "https:"), "/patch-arcade/");
  assert.equal(rootPath("/patch-arcade/missing", "https:"), "/patch-arcade/");
  assert.equal(rootPath("/patch-arcade", "https:"), "/patch-arcade/");
  assert.equal(rootPath("/patch-arcade-other/foo", "https:"), "/");
  assert.equal(rootPath("/foo/bar", "http:"), "/");
  assert.equal(rootPath("/", "http:"), "/");
  assert.equal(rootPath("/404.html", "file:"), "./index.html");
});

test("404 mini-puzzle obeys puzzle constraints and round logic", () => {
  const { puzzle404, playRound } = load404();
  assert.match(puzzle404.file, /^[a-z0-9_-]+\.(js|py|sql)$/);
  for (const field of [puzzle404.title, puzzle404.goal, puzzle404.why, puzzle404.fix]) {
    assert.ok(field.trim());
  }
  assert.ok(puzzle404.code.length >= 3 && puzzle404.code.length <= 9);
  for (const line of [...puzzle404.code, puzzle404.fix]) {
    assert.doesNotMatch(line, /[\r\n\t]/);
    assert.ok(line.length <= 56);
  }
  assert.ok(Number.isInteger(puzzle404.line) && puzzle404.code[puzzle404.line - 1]?.trim());
  assert.notEqual(puzzle404.code[puzzle404.line - 1], puzzle404.fix);
  assert.deepEqual(
    JSON.parse(JSON.stringify(playRound([puzzle404.line], puzzle404))),
    round([puzzle404.line], puzzle404)
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(playRound([1, 1, 2, 4], puzzle404))),
    { guesses: [1, 2, 4], won: false, done: true, lives: 0 }
  );
});

test("backup codes preserve gaps and compress consecutive UTC days", () => {
  for (const wins of [new Set(), new Set([0]), new Set([36, 0, 2, 1, 10, 35])]) {
    assert.deepEqual(decodeWins(encodeWins(wins, 36), 36), wins);
  }
  assert.equal(encodeWins(new Set([36, 0, 2, 1, 10, 35, -1, 37, 1.5]), 36), "v1.0-2.a.z-10");
  const year = new Set(Array.from({ length: 365 }, (_, i) => i));
  assert.equal(encodeWins(year, 364), "v1.0-a4");
  assert.deepEqual(decodeWins("v1.0-a4", 364), year);
});

test("reject a whole backup for malformed, overlapping or future days", () => {
  for (const code of [null, "", "v2.0", "v1.", "v1.-1", "v1.00", "v1.0!", "v1.0.1",
    "v1.1-1", "v1.2-1", "v1.0-2.2", "v1.2.0", "v1.0.b", "v1.0-zzzz", "v1" + ".0".repeat(1000)]) {
    assert.equal(decodeWins(code, 10), null, code);
  }
});

test("restoring twice keeps local wins and fills gaps without changing either input", () => {
  const local = new Set([0, 3]);
  const backup = decodeWins("v1.1-3", 3);
  const merged = mergeWins(local, backup);
  assert.equal(streak(3, merged), 4);
  assert.deepEqual(mergeWins(merged, backup), merged);
  assert.deepEqual(local, new Set([0, 3]));
  assert.deepEqual(backup, new Set([1, 2, 3]));
});

test("encrypted snapshots need their own key and reject edits and future wins", async () => {
  const wins = new Set([0, 1, 3]);
  const { code, key } = await encryptWins(wins, 3);
  const other = await encryptWins(wins, 3);
  assert.match(code, /^v2\.[A-Za-z0-9_-]+$/);
  assert.notEqual(other.code, code);
  assert.notEqual(other.key, key);
  assert.ok(!code.includes(key));
  assert.deepEqual(await decryptWins(code, key, 3), wins);
  assert.equal(await decryptWins(code, key, 2), null);
  for (const wrong of ["", "bad", other.key]) assert.equal(await decryptWins(code, wrong, 3), null);
  const edited = code.slice(0, 20) + (code[20] === "A" ? "B" : "A") + code.slice(21);
  for (const bad of [edited, code.slice(0, -1), code + "x".repeat(1000), "v2.!!!"]) {
    assert.equal(await decryptWins(bad, key, 3), null);
  }
});
