import type { Metadata } from "next";
import { Suspense } from "react";
import { auth } from "@clerk/nextjs/server";
import { Following, SignInToFollow } from "@/components/account/Following";
import { ReadingMix } from "@/components/account/ReadingMix";
import { Page } from "@/components/layout/Page";
import { Loading } from "@/components/Loading";
import { getDb } from "@/db/client";
import { getFeed } from "@/lib/stories";
import { listAlerts } from "@/server/alerts";
import { followedOutlets, followedTopics, storiesFor } from "@/server/follows";

export const metadata: Metadata = {
  title: "Following",
  description: "Follow outlets and topics, and see the political mix of what you read.",
};

async function MyFollowing() {
  const { userId } = await auth();
  if (!userId) return <SignInToFollow />;
  const db = getDb();
  const [feed, outletIds, topics, alerts] = await Promise.all([
    getFeed(),
    followedOutlets(db, userId),
    followedTopics(db, userId),
    listAlerts(db, userId),
  ]);
  return (
    <Following
      stories={storiesFor(feed, outletIds, topics, 30)}
      outletCount={outletIds.length}
      topics={topics}
      alerts={alerts}
    />
  );
}

export default function FollowingPage() {
  return (
    <Page title="Following">
      <Suspense fallback={<Loading />}>
        <MyFollowing />
      </Suspense>
      <div className="mt-14 max-w-2xl">
        <ReadingMix />
      </div>
    </Page>
  );
}
