"use client";

import { useState } from "react";
import { Check, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Shares the current page through the system sheet, or copies its link. */
export function ShareButton({ title }: { title: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  async function share() {
    const url = location.origin + location.pathname;
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setStatus("copied");
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      setStatus("failed");
    }
    setTimeout(() => setStatus("idle"), 2500);
  }

  return (
    <Button variant="outline" size="sm" onClick={share}>
      {status === "copied" ? <Check aria-hidden /> : <Share2 aria-hidden />}
      <span role="status">
        {status === "copied" ? "Link copied" : status === "failed" ? "Could not copy" : "Share"}
      </span>
    </Button>
  );
}
