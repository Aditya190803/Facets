import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isPrivate = createRouteMatcher(["/history(.*)", "/settings(.*)"]);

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
