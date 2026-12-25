/** Номерът на версията, която е на живо сега – телефонът го сравнява със своята (AutoUpdate.tsx). Готов файл от build-а. */
export function GET() {
  return Response.json({ v: process.env.NEXT_PUBLIC_VERSION });
}
