import { getDb } from "@/db/client";
import { siteUrl } from "@/lib/brand";
import { unsubscribeByToken } from "@/server/newsletter";

const page = (body: string) =>
  new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Facets newsletter</title><body style="font-family:system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 1rem;color:#0f1319;background:#f6f7f9">${body}</body></html>`,
    {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
      },
    },
  );

// GET only asks: mail scanners follow links, and must not unsubscribe people.
export function GET() {
  return page(
    `<h1>Unsubscribe from Facets?</h1><form method="post"><button style="font:inherit;padding:.6rem 1rem">Unsubscribe</button></form>`,
  );
}

export async function POST(req: Request) {
  await unsubscribeByToken(getDb(), new URL(req.url).searchParams.get("token") ?? "");
  return page(
    `<h1>You are unsubscribed</h1><p>You will not get the weekly digest any more. <a href="${siteUrl()}">Back to Facets</a></p>`,
  );
}
