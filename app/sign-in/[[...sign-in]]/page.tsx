import type { Metadata } from "next";
import { AuthPageLayout } from "@/components/auth/AuthPageLayout";
import { ClerkAuthEmbed } from "@/components/auth/ClerkAuthEmbed";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default function SignInPage() {
  return (
    <AuthPageLayout mode="sign-in">
      <ClerkAuthEmbed mode="sign-in" />
    </AuthPageLayout>
  );
}
