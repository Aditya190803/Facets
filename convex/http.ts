import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { siteUrl } from "./lib/env";

const http = httpRouter();

const page = (body: string) =>
  new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Facets newsletter</title><body style="font-family:Georgia,serif;max-width:32rem;margin:15vh auto;padding:0 1rem;color:#2b2320">${body}</body></html>`,
    {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy":
          "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'",
        "Referrer-Policy": "no-referrer",
      },
    },
  );

// GET only asks: mail scanners follow links, and must not unsubscribe people.
http.route({
  path: "/unsubscribe",
  method: "GET",
  handler: httpAction(async () =>
    page(
      `<h1>Unsubscribe from Facets?</h1><form method="post"><button style="font:inherit;padding:.6rem 1rem">Unsubscribe</button></form>`,
    ),
  ),
});

http.route({
  path: "/unsubscribe",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const token = new URL(req.url).searchParams.get("token") ?? "";
    if (token) await ctx.runMutation(internal.newsletter.unsubscribeByToken, { token });
    return page(
      `<h1>You are unsubscribed</h1><p>You will not get the weekly digest any more. <a href="${siteUrl()}">Back to Facets</a></p>`,
    );
  }),
});

export default http;
