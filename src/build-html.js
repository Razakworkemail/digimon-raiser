
const fs = require("fs");
const dir = "/workspace/digimon-raiser/";
const tpl = fs.readFileSync(dir + "src/template.html", "utf8");
const rules = fs.readFileSync(dir + "rules.json", "utf8").replace(/<\//g, "<\\/");
const engine = fs.readFileSync(dir + "engine.js", "utf8").replace(/<\/script/gi, "<\\/script");
const out = tpl.replace("__RULES__", () => rules.trim()).replace("__ENGINE__", () => engine.trim());
fs.writeFileSync(dir + "digimon-raiser.html", out);
// extract scripts and syntax check
const scripts = [...out.matchAll(/<script(?![^>]*application\/json)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
scripts.forEach((s, i) => { fs.writeFileSync("/tmp/dr-script-" + i + ".js", s); });
const json = out.match(/<script id="rules-data" type="application\/json">([\s\S]*?)<\/script>/)[1];
JSON.parse(json);
console.log("built", out.length, "scripts", scripts.length, "rules ok");
