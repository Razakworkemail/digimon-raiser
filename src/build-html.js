
const fs = require("fs");
const dir = "/workspace/digimon-raiser/";
const tpl = fs.readFileSync(dir + "src/template.html", "utf8");
const rules = fs.readFileSync(dir + "rules.json", "utf8").replace(/<\//g, "<\\/");
const engine = fs.readFileSync(dir + "engine.js", "utf8").replace(/<\/script/gi, "<\\/script");
// Embed sprites as data URIs so the single-file version works offline.
const sprites = {};
let total = 0;
if (fs.existsSync(dir + "sprites-png")) {
  // transparent PNGs (white background removed by edge flood fill; see README)
  for (const f of fs.readdirSync(dir + "sprites-png").sort()) {
    if (!f.endsWith(".png")) continue;
    const buf = fs.readFileSync(dir + "sprites-png/" + f);
    total += buf.length;
    sprites[f.replace(/\.png$/, "")] = "data:image/png;base64," + buf.toString("base64");
  }
}
const spriteJson = JSON.stringify(sprites);
let out = tpl.replace("__RULES__", () => rules.trim()).replace("__ENGINE__", () => engine.trim());
if (out.includes("__SPRITES__")) out = out.replace("__SPRITES__", () => spriteJson);
fs.writeFileSync(dir + "digimon-raiser.html", out);
console.log("built", out.length, "bytes; sprites", Object.keys(sprites).length, "raw bytes", total);
