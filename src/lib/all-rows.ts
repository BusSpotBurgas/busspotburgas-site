// Базата връща най-много 1000 реда на заявка, дори при .limit(5000) – останалите просто липсват.
// allRows чете на части, докато свършат. Заявката ТРЯБВА да е подредена по нещо уникално (напр. id),
// иначе между частите може да се повтори или пропусне ред.
const PAGE = 1000;

export async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) console.error("allRows:", error.message);
    const part = (data ?? []) as T[];
    rows.push(...part);
    if (error || part.length < PAGE) return rows;
  }
}
