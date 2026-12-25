import type { Auth } from "convex/server";
import { ConvexError } from "convex/values";

export async function requireUserId(ctx: { auth: Auth }): Promise<string> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new ConvexError("Please sign in to continue.");
  return identity.subject;
}
