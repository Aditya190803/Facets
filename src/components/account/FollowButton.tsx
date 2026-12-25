"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useConvexAuth, useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/format";

export function FollowButton({
  outletId,
  name,
  following,
}: {
  outletId: string;
  name: string;
  following: boolean;
}) {
  const router = useRouter();
  const { isLoading, isAuthenticated } = useConvexAuth();
  const [error, setError] = useState<string | null>(null);
  const setFollowing = useMutation(api.follows.setFollowing).withOptimisticUpdate(
    (store, { outletId: id, following: next }) => {
      const mine = store.getQuery(api.follows.mine, {});
      if (!mine) return;
      const others = mine.outletIds.filter((o) => o !== id);
      store.setQuery(
        api.follows.mine,
        {},
        {
          ...mine,
          outletIds: next ? [...others, id] : others,
        },
      );
    },
  );

  async function toggle() {
    if (!isAuthenticated) {
      router.push(`/sign-in?redirect_url=${encodeURIComponent(location.pathname)}`);
      return;
    }
    setError(null);
    try {
      await setFollowing({ outletId, following: !following });
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <Button
        size="sm"
        variant={following ? "secondary" : "outline"}
        disabled={isLoading}
        aria-label={`${following ? "Unfollow" : "Follow"} ${name}`}
        onClick={toggle}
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
