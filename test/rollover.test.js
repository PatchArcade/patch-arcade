"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const puzzles = require("../puzzles.json");

function start() {
  let now = Date.parse("2026-12-23T23:59:59Z");
  const saved = new Map();
  const elements = new Map();
  function element() {
    return {
      children: [], classList: { toggle() {} },
      append(...nodes) { this.children.push(...nodes); },
      replaceChildren() { this.children = []; },
      querySelector() { return this.children[0]; },
      contains() { return false; },
      setAttribute() {}, scrollIntoView() {}, focus() {}, select() {}
    };
  }
  function el(id) {
    if (!elements.has(id)) elements.set(id, element());
    return elements.get(id);
  }
  const context = vm.createContext({
    Date: class extends Date {
      constructor() { super(now); }
      static now() { return now; }
    },
    URL, URLSearchParams, location: new URL("https://example.org/"),
    history: { replaceState() {} },
    document: {
      getElementById: el, querySelector: el, addEventListener() {},
      createElement: element, createElementNS: element
    },
    window: { addEventListener() {}, scrollTo() {} },
    localStorage: { getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value) },
    bundledPuzzles: puzzles
  });
  for (const file of ["../engine.js", "../app.js"]) {
    vm.runInContext(fs.readFileSync(require.resolve(file), "utf8"), context);
  }
  return { el, saved, midnight() { now += 1000; } };
}

test("returning to Daily after midnight uses the new date, puzzle and win key", async () => {
  const { el, saved, midnight } = start();
  assert.equal(el("number").textContent, "#007");
  el("practice").onclick();
  midnight();
  el("daily").onclick();
  assert.match(el("date").textContent, /24 DEC 2026/);
  assert.equal(el("number").textContent, "#008");
  el("code").children[puzzles[7].line - 1].onclick();
  assert.equal(saved.get("pa1:wins"), "[7]");
  assert.equal(saved.get("pa1:day:7:" + puzzles[7].file), JSON.stringify([puzzles[7].line]));
  await el("copy-backup").onclick();
  assert.match(el("backup-code").value, /#sync=v1\.7$/);
});

test("a guess on yesterday's puzzle cannot spend a guess on today's", () => {
  const { el, saved, midnight } = start();
  midnight();
  el("code").children[puzzles[6].line - 1].onclick();
  assert.equal(el("number").textContent, "#008");
  assert.equal(saved.size, 0);
  assert.match(el("message").textContent, /new daily puzzle/);
});

test("a tab left open can restore today's win after midnight", () => {
  const { el, saved, midnight } = start();
  midnight();
  el("backup-code").value = "v1.7";
  el("restore").onsubmit({ preventDefault() {} });
  assert.equal(el("restore-preview").hidden, false);
  el("confirm-restore").onclick();
  assert.equal(saved.get("pa1:wins"), "[7]");
  assert.equal(el("streak").textContent, "1 day streak");
});
