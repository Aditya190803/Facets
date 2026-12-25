import type { Metadata } from "next";
import { ResultView } from "@/components/account/ResultView";

export const metadata: Metadata = {
  title: "Fact-check result",
  robots: { index: false, follow: false },
};

export default async function ResultPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <ResultView slug={decodeURIComponent(slug)} />;
}
