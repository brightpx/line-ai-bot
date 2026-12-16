const fs = require("fs");
const path = require("node:path");
const html = fs.readFileSync(path.join(__dirname, "..", "web", "dashboard.html"), "utf8");
let f = 0;
function has(name, s) {
  if (html.includes(s)) console.log(`PASS has: ${name}`);
  else { console.log(`FAIL missing: ${name}`); f++; }
}
has("install button", 'id="installAppBtn"');
has("captures beforeinstallprompt", "beforeinstallprompt");
has("calls prompt()", ".prompt()");
has("hides after appinstalled", "appinstalled");
has("hides when standalone", "standalone");
has("ios fallback hint", "เพิ่มไปที่หน้าจอโฮม");
if (f) { console.log(`\nRED: ${f} failed`); process.exit(1); }
console.log("\nGREEN: PWA install button present");
