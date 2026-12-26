/** Споделена снимка обикновено я поема sw.js. Ако той още не е тръгнал, отваряме качването, за да я избере човекът сам. */
export function POST() {
  return new Response(null, { status: 303, headers: { Location: "/upload" } });
}
