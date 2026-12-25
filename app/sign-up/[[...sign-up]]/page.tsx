import type { Metadata } from "next";
import { AuthPageLayout } from "@/components/auth/AuthPageLayout";
import { ClerkAuthEmbed } from "@/components/auth/ClerkAuthEmbed";

export const metadata: Metadata = { title: "Sign up", robots: { index: false } };

export default function SignUpPage() {
  return (
    <AuthPageLayout mode="sign-up">
      <ClerkAuthEmbed mode="sign-up" />
    </AuthPageLayout>
  );
}
