import type { Metadata } from "next";
import { Following } from "@/components/account/Following";
import { ReadingMix } from "@/components/account/ReadingMix";
import { Page } from "@/components/layout/Page";

export const metadata: Metadata = {
  title: "Following",
  description: "Follow outlets and topics, and see the political mix of what you read.",
};

export default function FollowingPage() {
  return (
    <Page title="Following">
      <Following />
      <div className="mt-14 max-w-2xl">
        <ReadingMix />
      </div>
    </Page>
  );
}
