import { ImageResponse } from "next/og";
import { getCurrentUser } from "@/lib/auth";
import { publicPhotoUrl } from "@/lib/photo-shared";
import { getMyCollection } from "@/lib/collection";

// „Свали колекцията като картинка“ – една голяма картинка с всички снимани коли на спотъра.
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new Response("login", { status: 401 });
  const items = await getMyCollection(user.id);
  const cols = items.length > 48 ? 8 : items.length > 24 ? 6 : 4;
  const W = 1200;
  const gap = 10;
  const cell = Math.floor((W - 60 - gap * (cols - 1)) / cols);
  const shown = items.slice(0, cols * 10);
  const rows = Math.max(1, Math.ceil(shown.length / cols));
  const H = 150 + rows * (Math.round(cell * 0.5625) + 34 + gap) + 50;
  const name = user.profile.display_name ?? "spotter";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#0F1B26", color: "white", padding: 30 }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
          <div style={{ display: "flex", fontSize: 44, fontWeight: 700 }}>{name}</div>
          <div style={{ display: "flex", fontSize: 28, color: "#7FC4E8" }}>{`${items.length} 🚌`}</div>
        </div>
        <div style={{ display: "flex", fontSize: 22, color: "#9FB3C2", marginTop: 4, marginBottom: 20 }}>busspotburgas.netlify.app</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap }}>
          {shown.map((v) => (
            <div key={v.fleet} style={{ display: "flex", flexDirection: "column", width: cell, borderRadius: 10, overflow: "hidden", background: "#1B2B38" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={publicPhotoUrl(v.photo, "thumb")} width={cell} height={Math.round(cell * 0.5625)} style={{ objectFit: "cover" }} alt="" />
              <div style={{ display: "flex", justifyContent: "center", fontSize: 24, fontWeight: 700, padding: "4px 0" }}>{v.fleet}</div>
            </div>
          ))}
        </div>
      </div>
    ),
    { width: W, height: H, headers: { "Content-Disposition": `attachment; filename="busspotburgas-kolekcia.png"`, "Cache-Control": "private, no-store" } }
  );
}
