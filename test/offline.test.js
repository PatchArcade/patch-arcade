"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const test = require("node:test");
const assert = require("node:assert/strict");

test("the offline favicon uses an embedded SVG data URL", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "patch-arcade-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const output = path.join(dir, "patch-arcade.html");
  execFileSync(process.execPath, ["offline.js", output], { cwd: path.join(__dirname, "..") });

  const html = fs.readFileSync(output, "utf8");
  const icon = html.match(/<link\b(?=[^>]*\brel=["']icon["'])[^>]*\bhref=["']([^"']+)["']/i);
  assert.ok(icon, "missing favicon link");
  assert.match(icon[1], /^data:image\/svg\+xml;base64,/);
});
