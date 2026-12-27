import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { VerifyForm } from "@/components/account/VerifyForm";
import { Page } from "@/components/layout/Page";
import { getDb } from "@/db/client";
import { usageToday } from "@/server/usage";

export const metadata: Metadata = {
  title: "Fact-check",
  description: "Check a claim, headline or article against published coverage, with sources.",
  alternates: { canonical: "/verify" },
};

/** A fact-check searches the web and waits for an AI model, all in one server action. */
export const maxDuration = 120;

export default async function VerifyPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const { q } = await searchParams;
  const { userId } = await auth();
  const usage = userId ? await usageToday(getDb(), userId) : null;
  return (
    <Page
      narrow
      title="Fact-check a claim"
      intro="We search published coverage and ask an AI model whether it supports the claim. You get a verdict and the sources behind it."
    >
      <VerifyForm initial={typeof q === "string" ? q.slice(0, 5000) : ""} usage={usage} />
      <div className="mt-10 space-y-3 border-t pt-6 text-sm text-muted-foreground">
        <p>
          The model can be wrong, so read the sources before you share a result. Results have an
          unlisted link that anyone you send it to can open.
        </p>
        <p>
          Your text is sent to a search service and an AI provider. Leave out personal details.{" "}
          <Link href="/legal" className="link">
            Privacy
          </Link>
        </p>
      </div>
    </Page>
  );
}
