// Текстът на условието: „Снимай 3 различни коли от модел Irizar ie bus 12“
type C = { kind: string; param: string | null; target: number };

export function challengeText(c: C, t: Record<string, string>, models: Map<string, string>) {
  const n = String(c.target);
  switch (c.kind) {
    case "model":
      return t.c_model.replace("{n}", n).replace("{x}", models.get(c.param ?? "") ?? c.param ?? "");
    case "line":
      return t.c_line.replace("{n}", n).replace("{x}", c.param ?? "");
    case "kind":
      // свой текст за всеки вид („Снимай салона отвътре на 3 различни коли“), иначе общият
      return (t[`c_kind_${c.param}`] ?? t.c_kind.replace("{x}", t[`pk_${c.param}`] ?? c.param ?? "")).replace("{n}", n);
    case "night":
      return t.c_night.replace("{n}", n);
    default:
      return t.c_vehicles.replace("{n}", n);
  }
}
