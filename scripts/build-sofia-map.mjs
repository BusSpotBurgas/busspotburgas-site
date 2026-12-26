// Сглобява картата „София на живо“ от sofia-map/ в public/sofia/karta.html (една страница без външни файлове).
import { readFileSync, writeFileSync } from "node:fs";

const read = (f) => readFileSync(new URL(`../sofia-map/${f}`, import.meta.url), "utf8");
const parts = ["karta-page.js", "karta-plus.js", "bez-liniya.js", "dnevnik.js", "rezhimi.js", "nahodki.js", "nastroyki.js", "idei.js"];
const html = read("template.html")
  .replace("/*DATA*/null", () => read("fleet.json").trim())
  .replace("/*KARTA*/", () => parts.map(read).join("\n"));
new Function(html.slice(html.indexOf("<script>{") + 8, html.lastIndexOf("</script>"))); // хваща грешки в писането
writeFileSync(new URL("../public/sofia/karta.html", import.meta.url), html);
console.log("public/sofia/karta.html", html.length >> 10, "KB");
