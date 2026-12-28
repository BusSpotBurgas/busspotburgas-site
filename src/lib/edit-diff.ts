// ✏️ Какво точно е поправил админът – за известието и имейла до автора.
export type EditChange = { k: "fleet" | "line" | "kind" | "place" | "ad" | "shotOn" | "also" | "description" | "point"; a?: string; b?: string };
type Snap = { fleet: string; line: string; kind: string; place: string; ad: string; shotOn: string; also: string; description: string; point: string };

export function editChanges(a: Snap, b: Snap): EditChange[] {
  const out: EditChange[] = [];
  for (const k of ["fleet", "line", "place", "kind", "ad", "shotOn", "also"] as const) if (a[k] !== b[k]) out.push({ k, a: a[k], b: b[k] });
  // дългите неща само се споменават
  for (const k of ["description", "point"] as const) if (a[k] !== b[k]) out.push({ k });
  return out;
}

const NAMES: Record<EditChange["k"], [string, string]> = {
  fleet: ["кола", "vehicle"], line: ["линия", "line"], place: ["място", "place"], kind: ["вид", "kind"], ad: ["реклама", "ad"],
  shotOn: ["дата", "date"], also: ["други автобуси", "other vehicles"], description: ["описанието", "description"], point: ["точката на картата", "map pin"],
};
const KINDS: Record<string, [string, string]> = { exterior: ["отвън", "exterior"], interior: ["отвътре", "interior"], cab: ["кабина", "cab"], depot: ["гараж", "depot"] };

/** „линия 3 → 15, място „Дунав“ → „Демокрация““ */
export function changesText(list: EditChange[] | undefined, l: "bg" | "en"): string {
  const i = l === "bg" ? 0 : 1;
  const none = ["няма", "none"][i];
  const show = (k: EditChange["k"], v = "") => {
    if (!v) return none;
    if (k === "kind") return KINDS[v]?.[i] ?? v;
    if (k === "shotOn") return v.split("-").reverse().join(".");
    const s = v.length > 40 ? `${v.slice(0, 39)}…` : v;
    return k === "place" || k === "ad" ? (i ? `“${s}”` : `„${s}“`) : s;
  };
  return (Array.isArray(list) ? list : []).filter((c) => c && NAMES[c.k]).map((c) => (c.k === "description" || c.k === "point" ? NAMES[c.k][i] : `${NAMES[c.k][i]} ${show(c.k, c.a)} → ${show(c.k, c.b)}`)).join(", ");
}
