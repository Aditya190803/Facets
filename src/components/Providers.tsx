"use client";

import type { ReactNode } from "react";
import { ClerkProvider } from "@clerk/nextjs";
import { ui } from "@clerk/ui";
import { facetsClerkAppearance } from "@/lib/clerkAuthAppearance";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ClerkProvider
      ui={ui}
      appearance={facetsClerkAppearance}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      afterSignOutUrl="/"
    >
      {children}
    </ClerkProvider>
  );
}
