"use client";

import { SignIn, SignUp } from "@clerk/nextjs";
import { AuthFormSkeleton } from "@/components/auth/AuthFormSkeleton";
import { ClerkAuthCard } from "@/components/auth/ClerkAuthCard";
import { facetsAuthEmbedAppearance } from "@/lib/clerkAuthAppearance";

export function ClerkAuthEmbed({ mode }: { mode: "sign-in" | "sign-up" }) {
  const shared = {
    appearance: facetsAuthEmbedAppearance,
    fallback: <AuthFormSkeleton mode={mode} />,
    fallbackRedirectUrl: "/",
  };
  return (
    <ClerkAuthCard mode={mode}>
      {mode === "sign-in" ? (
        <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" {...shared} />
      ) : (
        <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" {...shared} />
      )}
    </ClerkAuthCard>
  );
}
