// Build a single, self-contained edition using only Node.js built-ins.
const fs = require("node:fs");
const read = name => fs.readFileSync(name, "utf8");
let html = read("index.html");
for (const image of ["bug", "track"]) {
  const file = "art/" + image + ".svg";
  const url = "data:image/svg+xml;base64," + fs.readFileSync(file).toString("base64");
  html = html.replaceAll("./" + file, url).replaceAll(file, url);
}
const data = JSON.stringify(JSON.parse(read("puzzles.json"))).replaceAll("<", "\\u003c");
html = html.replace('<link rel="stylesheet" href="style.css">', () => "<style>" + read("style.css") + "</style>");
html = html.replace('<script src="engine.js" defer></script>', "")
  .replace('<script src="app.js" defer></script>', "")
  .replace("</body>", () => "<script>\nconst bundledPuzzles = " + data + ";\n" +
    read("engine.js") + "\n" + read("app.js") + "\n</script></body>");
fs.writeFileSync(process.argv[2] || "patch-arcade.html", html);
