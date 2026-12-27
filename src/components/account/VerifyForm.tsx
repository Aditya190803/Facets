"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ErrorText } from "@/components/ErrorText";
import { Button } from "@/components/ui/button";
import { unwrap } from "@/lib/actionResult";
import { factCheckAction } from "@/lib/actions";
import { useTask } from "@/lib/useTask";

const MAX = 5000;

/** `usage` is null for signed-out readers. */
export function VerifyForm({
  initial,
  usage,
}: {
  initial: string;
  usage: { used: number; limit: number } | null;
}) {
  const [content, setContent] = useState(initial);
  const router = useRouter();
  const { busy, error, run } = useTask();

  async function submit(e: FormEvent) {
    e.preventDefault();
    const slug = await run(() => unwrap(factCheckAction(content)));
    if (slug) router.push(`/result/${slug}`);
  }

  const signIn = `/sign-in?redirect_url=${encodeURIComponent(
    content.trim() ? `/verify?q=${encodeURIComponent(content.trim().slice(0, 500))}` : "/verify",
  )}`;

  return (
    <form onSubmit={submit} className="space-y-4">
      <label htmlFor="claim" className="block font-medium">
        Claim, headline or article link
      </label>
      <textarea
        id="claim"
        className="field h-36 py-3 leading-relaxed"
        required
        minLength={8}
        maxLength={MAX}
        value={content}
        onChange={(e) => setContent(e.target.value)}
      />
      <div className="flex flex-wrap items-center gap-4">
        {usage ? (
          <Button type="submit" disabled={busy || content.trim().length < 8}>
            {busy ? "Checking…" : "Check it"}
          </Button>
        ) : (
          <Button asChild>
            <Link href={signIn}>Sign in to check</Link>
          </Button>
        )}
        <p role="status" className="text-sm text-muted-foreground">
          {busy
            ? "Searching coverage and weighing it. This can take up to a minute."
            : usage &&
              `${Math.max(0, usage.limit - usage.used)} of ${usage.limit} AI requests left today`}
        </p>
      </div>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}
