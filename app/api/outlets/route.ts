import { NextRequest, NextResponse } from "next/server";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../../../convex/_generated/api";

export const dynamic = "force-dynamic";

function client() {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!url) return null;
  return new ConvexHttpClient(url);
}

/** Public JSON for extension: GET /api/outlets?domain=thehindu.com or list all. */
export async function GET(req: NextRequest) {
  const c = client();
  if (!c) {
    return NextResponse.json({ error: "Convex not configured" }, { status: 503 });
  }

  const domain = req.nextUrl.searchParams.get("domain")?.trim();
  try {
    if (domain) {
      const data = await c.query(api.outlets.byDomain, { domain });
      return NextResponse.json(data, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
        },
      });
    }
    const data = await c.query(api.outlets.list, {});
    return NextResponse.json(data, {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "lookup failed" },
      { status: 500 },
    );
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}
