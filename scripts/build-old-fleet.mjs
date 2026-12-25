// Старият автопарк на Бургасбус → src/data/old-fleet.json
// Данни: списъкът на busphoto.eu (само факти, без снимки), изтеглен с позволение; винаги се показва с линк към тях.
// Пуска се на ръка:  npm run fleet:old -- <папка с p0.html и p1.html>
import { readFileSync, writeFileSync } from "node:fs";

const SRC = process.argv[2] ?? "../star-avtopark/html";
const text = (s) => s.replace(/<br[^>]*>/g, "; ").replace(/<[^>]+>/g, "").replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&mdash;?/g, "—").replace(/\s+/g, " ").trim();
const rows = new Map();
for (const f of ["p0.html", "p1.html"])
  for (const [, attrs, raw] of readFileSync(`${SRC}/${f}`, "utf8").matchAll(/<tr([^>]*)>([\s\S]*?)<\/tr>/g)) {
    const id = raw.match(/\/vehicle\/(\d+)/)?.[1];
    if (!id) continue;
    const c = [...raw.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => text(m[1]));
    const code = Number(attrs.match(/class="s(\d+)/)?.[1]);
    const wide = c.length === 12;
    const row = { code, moved: code === 21 || code === 31, no: c[0], plate: c[1], model: c[2], built: c[5], since: c[6], start: c[7], halt: c[8], to: wide ? c[9] : "", scrap: wide ? c[10] : "", note: c.at(-1) };
    rows.set(id, [...(rows.get(id) ?? []), row]);
  }

const LAT = { A: "А", B: "В", C: "С", E: "Е", H: "Н", K: "К", M: "М", O: "О", P: "Р", T: "Т", X: "Х", Y: "У" };
const plate = (s) => s.replace(/[ABCEHKMOPTXY]/g, (x) => LAT[x]);
const year = (s) => Number(s?.match(/(19|20)\d{2}/)?.[0]) || null;
const stamp = (s) => { const y = year(s); return y ? y * 100 + Number(s.match(/(\d{2})\.(19|20)\d{2}/)?.[1] ?? 0) : 0; };
const CITY = { Rotterdam: "Ротердам", "Komfort-Burgas": "Комфорт-Бургас", Klagenfurt: "Клагенфурт", Linz: "Линц", "Lukoil Neftochim": "Лукойл Нефтохим", Amsterdam: "Амстердам", Munich: "Мюнхен", Siegen: "Зиген", Magdeburg: "Магдебург", Berlin: "Берлин", Eindhoven: "Айндховен", Sofia: "София", Kiel: "Кил", Apolda: "Аполда", Chemnitz: "Кемниц", Steinfurt: "Щайнфурт", "Omega-3": "Омега-3", "Hamm (Westfalen)": "Хам", Varna: "Варна", Bonn: "Бон", Bremen: "Бремен", Salzburg: "Залцбург", Münster: "Мюнстер", Botevgrad: "Ботевград", Sliven: "Сливен", Dresden: "Дрезден", Göttingen: "Гьотинген", Braunschweig: "Брауншвайг", Hannover: "Хановер", Mönchengladbach: "Мьонхенгладбах", Bielefeld: "Билефелд", Bochum: "Бохум", Lausanne: "Лозана", Primorsko: "Приморско", Pomorie: "Поморие", Nesebar: "Несебър", Aytos: "Айтос" };
const TR = { а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", и: "i", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ч: "ch" };

/** Модел → семейство (карта в страницата), вид за силуета и цвят */
function family(m) {
  let x;
  if ((x = m.match(/^Ikarus (\d+)/))) return [`Икарус ${x[1]}`, `Ikarus ${x[1]}`, x[1] === "280" || x[1] === "180" ? "18m" : "12m", "#C2410C"];
  if ((x = m.match(/^Chavdar (.+)/))) return [`Чавдар ${x[1].replace(/^B/, "Б").replace("M", "М").replace("G", "Г")}`, m, "12m", "#B45309"];
  if (/^Mercedes-Benz O405/.test(m)) return ["Mercedes-Benz O405", "Mercedes-Benz O405", "12m", "#475569"];
  if (/^MAN A11/.test(m)) return ["MAN NG272", "MAN NG272", "18m", "#0F766E"];
  if (/^Setra/.test(m)) return ["Setra", "Setra", "12m", "#7C2D12"];
  if (/^Neoplan N40/.test(m)) return ["Neoplan N40", "Neoplan N40", "12m", "#6D28D9"];
  if (/^(Hainje|Den Oudsten|Anadolu Isuzu|Tedom|Neoplan N116)/.test(m)) {
    const n = m.replace("Anadolu ", "");
    return [n, n, /Isuzu/.test(m) ? "9m" : "12m", { H: "#0369A1", D: "#0E7490", A: "#BE185D", T: "#15803D", N: "#4338CA" }[m[0]]];
  }
  return ["Други модели", "Other models", "12m", "#64748B"];
}

const FATE = { 3: "stopped", 4: "abandoned", 5: "scrapped", 6: "unknown", 8: "transferred", 9: "moved" };
const models = new Map();
let skipped = 0;
for (const [id, list] of rows) {
  list.sort((a, b) => (stamp(a.since) || 999999) - (stamp(b.since) || 999999) || b.moved - a.moved);
  const last = list.findLast((r) => !r.moved) ?? list.at(-1);
  if (last.code % 10 === 1 && !last.moved) { skipped++; continue; } // още кара или състоянието не е отбелязано
  if (/^(Solaris|Karsan)/.test(last.model)) { skipped++; continue; } // днешният автопарк
  const notes = list.map((r) => r.note).join("; ");
  const place = (kind) => notes.match(new RegExp(`\\b${kind} ([^,;]+)`, "g"))?.map((s) => s.slice(kind.length + 1).trim()).map((s) => CITY[s] && [CITY[s], s]).find(Boolean) ?? null;
  let from = place("ex");
  if (!from && /До [\d.]+ — София/.test(notes)) from = ["София", "Sofia"];
  const extra = [
    /Комсомолски екипаж/.test(notes) && ["Комсомолски екипаж", "Komsomol crew bus"],
    /АВАРИ/.test(notes) && ["Аварийна кола", "Breakdown vehicle"],
    /Учеб/.test(notes) && ["Учебна кола", "Driver-training bus"],
    /Ремарке/.test(notes) && ["С ремарке", "With a trailer"],
  ].filter(Boolean);
  const [bg, en, silhouette, color] = family(last.model);
  const slug = en.toLowerCase().replace(/[а-я]/g, (c) => TR[c] ?? "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const years = list.map((r) => year(r.since) ?? year(r.start)).filter(Boolean);
  const end = year(last.halt) ?? year(last.to) ?? year(last.scrap);
  const model = models.get(slug) ?? { slug, bg, en, silhouette, color, cars: [] };
  models.set(slug, model);
  model.cars.push({
    id: Number(id), plates: [...new Set(list.map((r) => plate(r.plate)))], no: last.no || null, type: last.model === "(not in the list)" ? null : last.model,
    built: year(last.built), since: years.length ? Math.min(...years) : null, end, scrap: year(last.scrap), fate: FATE[last.code % 10] ?? "unknown",
    from, to: last.code % 10 === 9 ? place("to") : null, extra,
  });
}
const out = [...models.values()].sort((a, b) => (a.slug === "other-models") - (b.slug === "other-models") || b.cars.length - a.cars.length);
for (const m of out) m.cars.sort((a, b) => (a.since ?? 9999) - (b.since ?? 9999) || a.plates[0].localeCompare(b.plates[0], "bg"));
writeFileSync("src/data/old-fleet.json", JSON.stringify(out));
const cars = out.flatMap((m) => m.cars);
for (const m of out) console.log(m.bg, "|", m.slug, m.cars.length, Math.min(...m.cars.map((c) => c.since ?? 9999)), Math.max(...m.cars.map((c) => c.end ?? 0)));
console.log(`Готово ✔ ${cars.length} коли, ${out.length} модела; пропуснати ${skipped}; без начало ${cars.filter((c) => !c.since).length}, без край ${cars.filter((c) => !c.end).length}; край преди начало ${cars.filter((c) => c.end && c.since && c.end < c.since).length}; отишли без място ${cars.filter((c) => c.fate === "moved" && !c.to).length}`);
// Малък указател за търсачката; тегли се чак когато някой започне да търси
writeFileSync("public/old-fleet-index.json", JSON.stringify(out.flatMap((m) => m.cars.map((c) => [c.id, m.slug, c.plates.join(" → "), c.no ?? "", c.since, c.end]))));
