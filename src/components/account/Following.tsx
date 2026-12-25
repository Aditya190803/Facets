"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { X } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { ErrorText } from "@/components/ErrorText";
import { StoryList } from "@/components/story/StoryList";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { plural, timeAgo } from "@/lib/format";
import { useTask } from "@/lib/useTask";

export function Loading() {
  return (
    <div className="space-y-3" role="status" aria-label="Loading">
      <Skeleton className="h-6 w-2/3" />
      <Skeleton className="h-6 w-1/2" />
      <Skeleton className="h-6 w-3/5" />
    </div>
  );
}

function Topics() {
  const topics = useQuery(api.topics.list);
  const follow = useMutation(api.topics.follow);
  const unfollow = useMutation(api.topics.unfollow);
  const [draft, setDraft] = useState("");
  const { busy, error, run } = useTask();

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!draft.trim()) return;
    const ok = await run(async () => {
      await follow({ topic: draft });
      return true;
    });
    if (ok) setDraft("");
  }

  return (
    <section aria-labelledby="topics">
      <h2 id="topics" className="font-display text-2xl font-semibold">
        Topics
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        A name, place or phrase. You get an alert when a headline mentions it.
      </p>
      <form onSubmit={add} className="mt-4 flex gap-2">
        <input
          className="field"
          aria-label="Topic to follow"
          placeholder="e.g. interest rates"
          maxLength={60}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <Button type="submit" disabled={busy}>
          Follow
        </Button>
      </form>
      <div className="mt-2">
        <ErrorText>{error}</ErrorText>
      </div>
      <ul className="mt-3 flex flex-wrap gap-2">
        {topics?.map((t) => (
          <li key={t} className="flex items-center rounded-md bg-secondary pl-3 text-sm">
            {t}
            <button
              type="button"
              aria-label={`Unfollow ${t}`}
              className="p-2 text-muted-foreground hover:text-foreground"
              onClick={() => run(() => unfollow({ topic: t }))}
            >
              <X className="size-4" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Alerts() {
  const data = useQuery(api.alerts.listMine, {});
  const markRead = useMutation(api.alerts.markRead);
  const markAll = useMutation(api.alerts.markAllRead);
  return (
    <section id="alerts" aria-labelledby="alerts-title" className="scroll-mt-6">
      <div className="flex items-center justify-between gap-4">
        <h2 id="alerts-title" className="font-display text-2xl font-semibold">
          Alerts
        </h2>
        {data && data.unread > 0 && (
          <Button size="sm" variant="outline" onClick={() => void markAll()}>
            Mark all read
          </Button>
        )}
      </div>
      {!data ? (
        <div className="mt-4">
          <Loading />
        </div>
      ) : data.alerts.length === 0 ? (
        <p className="mt-2 text-muted-foreground">
          Nothing yet. New stories on your topics will appear here.
        </p>
      ) : (
        <ul className="mt-3 max-h-96 divide-y overflow-y-auto border-y">
          {data.alerts.map((a) => (
            <li key={a.id} className="py-3">
              <Link
                href={`/story/${a.storySlug}`}
                onClick={() => void markRead({ id: a.id })}
                className={
                  a.readAt
                    ? "text-muted-foreground hover:underline"
                    : "font-semibold hover:underline"
                }
              >
                {a.storyTitle}
              </Link>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {a.readAt ? "" : "New: "}
                {a.topic}, {timeAgo(a.createdAt)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ForYou() {
  const stories = useQuery(api.stories.forYou, {});
  const follows = useQuery(api.follows.mine);
  return (
    <section aria-labelledby="for-you">
      <h2 id="for-you" className="font-display text-2xl font-semibold">
        Stories for you
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {follows
          ? `From ${plural(follows.outletIds.length, "followed outlet")} and your topics. `
          : ""}
        <Link href="/sources" className="link">
          Choose outlets
        </Link>
      </p>
      {!stories ? (
        <div className="mt-6">
          <Loading />
        </div>
      ) : stories.length ? (
        <StoryList stories={stories} />
      ) : (
        <p className="mt-6 border-y py-8 text-muted-foreground">
          Follow some outlets or topics and their stories will show up here.
        </p>
      )}
    </section>
  );
}

export function Following() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  if (isLoading) return <Loading />;
  if (!isAuthenticated) {
    return (
      <div className="border-y py-10">
        <p className="max-w-prose">
          Sign in to follow outlets and topics, build a feed from them and get alerts. It is free.
        </p>
        <Button className="mt-5" asChild>
          <Link href="/sign-in?redirect_url=/following">Sign in</Link>
        </Button>
      </div>
    );
  }
  return (
    <div className="grid gap-12 lg:grid-cols-[1fr_20rem]">
      <div className="order-last min-w-0 lg:order-first">
        <ForYou />
      </div>
      <div className="space-y-10">
        <Alerts />
        <Topics />
      </div>
    </div>
  );
}
