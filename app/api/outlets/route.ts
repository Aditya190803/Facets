import { NextResponse, type NextRequest } from "next/server";
import { getOutletByDomain, getOutlets } from "@/lib/stories";

const CORS = { "Access-Control-Allow-Origin": "*" };
const CACHED = { ...CORS, "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" };

/**
 * Public ratings API, used by the browser extension.
 * `?domain=thehindu.com` returns `{ outlet }` (null when not tracked); without it, `{ outlets }`.
 */
export async function GET(req: NextRequest) {
  const domain = req.nextUrl.searchParams.get("domain")?.trim().toLowerCase();
  if (domain && domain.length > 253) {
    return NextResponse.json({ error: "Invalid domain" }, { status: 400, headers: CORS });
  }
  try {
    const body = domain
      ? { outlet: await getOutletByDomain(domain) }
      : { outlets: await getOutlets() };
    return NextResponse.json(body, { headers: CACHED });
  } catch (e) {
    console.error("outlet lookup failed", e);
    return NextResponse.json({ error: "Lookup failed" }, { status: 502, headers: CORS });
  }
}
