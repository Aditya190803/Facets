"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/format";

/** The parent owns the state and updates it at once; `onChange` rejects if saving failed. */
export function FollowButton({
  name,
  following,
  onChange,
}: {
  name: string;
  following: boolean;
  onChange: (following: boolean) => Promise<void>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { isLoaded, isSignedIn } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function toggle() {
    if (!isSignedIn) {
      router.push(`/sign-in?redirect_url=${encodeURIComponent(pathname)}`);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await onChange(!following);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <Button
        size="sm"
        variant={following ? "secondary" : "outline"}
        disabled={!isLoaded}
        aria-busy={busy}
        aria-label={`${following ? "Unfollow" : "Follow"} ${name}`}
        onClick={() => {
          if (!busy) void toggle();
        }}
      >
        {following ? "Following" : "Follow"}
      </Button>
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}
