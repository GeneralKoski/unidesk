import { NextResponse } from "next/server";
import { isKnownEllyBase } from "@unidesk/core";
import { ellyForBaseOrNull } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  // "base" dice su quale istanza Elly vive il corso: gli id sono per-istanza.
  // Senza, si ricade su quella corrente e i corsi degli anni passati non si
  // aprono. ellyForBaseOrNull valida la base contro quelle configurate.
  const base = params.get("base");
  // Non un 401: il client lo prenderebbe per sessione scaduta e uscirebbe.
  if (base && !isKnownEllyBase(base)) {
    return NextResponse.json({ error: "Istanza Elly sconosciuta" }, { status: 400 });
  }
  const client = await ellyForBaseOrNull(base);
  if (!client) return NextResponse.json({ error: "Non autenticato" }, { status: 401 });
  try {
    const param = params.get("courseid");
    if (!param) {
      return NextResponse.json({ error: "courseid mancante" }, { status: 400 });
    }
    return NextResponse.json(await client.getCourseContents(Number(param)));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
