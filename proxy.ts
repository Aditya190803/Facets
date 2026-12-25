import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isPrivate = createRouteMatcher(["/history(.*)", "/settings(.*)"]);

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
const convexOrigins = convexUrl
  ? [new URL(convexUrl).origin, new URL(convexUrl).origin.replace(/^http/, "ws")]
  : [];

export default clerkMiddleware(
  async (auth, req) => {
    if (isPrivate(req)) await auth.protect();
  },
  {
    signInUrl: "/sign-in",
    signUpUrl: "/sign-up",
    // Clerk adds the origins its own widgets need.
    contentSecurityPolicy: {
      directives: {
        "connect-src": convexOrigins,
        "font-src": ["'self'"],
        "object-src": ["'none'"],
        "base-uri": ["'self'"],
        "frame-ancestors": ["'none'"],
      },
    },
  },
);

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|webmanifest|xml|txt)).*)",
    "/(api|trpc)(.*)",
  ],
};
