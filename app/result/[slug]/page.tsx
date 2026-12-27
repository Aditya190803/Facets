import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { ResultView } from "@/components/account/ResultView";
import { getDb } from "@/db/client";
import { verificationBySlug } from "@/server/verifications";

export const metadata: Metadata = {
  title: "Fact-check result",
  robots: { index: false, follow: false },
};

export default async function ResultPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { userId } = await auth();
  // Real slugs are base64url, so anything else needs no lookup.
  const result = /^[\w-]{1,64}$/.test(slug)
    ? await verificationBySlug(getDb(), slug, userId)
    : null;
  return <ResultView result={result} />;
}
