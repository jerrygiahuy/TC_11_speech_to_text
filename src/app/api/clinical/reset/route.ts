import { assertLocalDemoRequest } from "@/server/clinical/repository";
import { resetClinicalData } from "@/server/clinical/reset";
import { clinicalResponse } from "@/server/clinical/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertLocalDemoRequest(request);
    resetClinicalData();
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return clinicalResponse(error);
  }
}
