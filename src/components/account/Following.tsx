"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { ErrorText } from "@/components/ErrorText";
import { StoryList } from "@/components/story/StoryList";
import { Button } from "@/components/ui/button";
import { ALERTS_READ } from "@/components/layout/AccountMenu";
import type { StoryCard } from "@/core/feed";
import { unwrap } from "@/lib/actionResult";
import { followTopicAction, markAlertsReadAction, unfollowTopicAction } from "@/lib/actions";
import { plural, timeAgo } from "@/lib/format";
import { useTask } from "@/lib/useTask";

export type Alert = {
  id: number;
  topic: string;
  storySlug: string;
  storyTitle: string;
  createdAt: number;
  readAt: number | null;
};

function Topics({ topics }: { topics: string[] }) {
  const [draft, setDraft] = useState("");
  const { busy, error, run } = useTask();

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!draft.trim()) return;
    const ok = await run(async () => {
      await unwrap(followTopicAction(draft));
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
        {topics.map((t) => (
          <li key={t} className="flex items-center rounded-md bg-secondary pl-3 text-sm">
            {t}
            <button
              type="button"
              aria-label={`Unfollow ${t}`}
              className="p-2 text-muted-foreground hover:text-foreground"
              onClick={() => run(() => unwrap(unfollowTopicAction(t)))}
            >
              <X className="size-4" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Alerts({ alerts }: { alerts: Alert[] }) {
  /** Ids read since the page loaded. */
  const [read, setRead] = useState<ReadonlySet<number>>(new Set());
  const { busy, error, run } = useTask();
  const isRead = (a: Alert) => a.readAt !== null || read.has(a.id);

  async function mark(id?: number) {
    const ok = await run(async () => {
      await unwrap(markAlertsReadAction(id));
      return true;
    });
    if (!ok) return;
    setRead(new Set(id === undefined ? alerts.map((a) => a.id) : [...read, id]));
    window.dispatchEvent(new Event(ALERTS_READ));
  }

  return (
    <section id="alerts" aria-labelledby="alerts-title" className="scroll-mt-6">
      <div className="flex items-center justify-between gap-4">
        <h2 id="alerts-title" className="font-display text-2xl font-semibold">
          Alerts
        </h2>
        {alerts.some((a) => !isRead(a)) && (
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void mark()}>
            Mark all read
          </Button>
        )}
      </div>
      <ErrorText>{error}</ErrorText>
      {alerts.length === 0 ? (
        <p className="mt-2 text-muted-foreground">
          Nothing yet. New stories on your topics will appear here.
        </p>
      ) : (
        <ul className="mt-3 max-h-96 divide-y overflow-y-auto border-y">
          {alerts.map((a) => (
            <li key={a.id} className="py-3">
              <Link
                href={`/story/${a.storySlug}`}
                onClick={() => void mark(a.id)}
                className={
                  isRead(a)
                    ? "text-muted-foreground hover:underline"
                    : "font-semibold hover:underline"
                }
              >
                {a.storyTitle}
              </Link>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {isRead(a) ? "" : "New: "}
                {a.topic}, {timeAgo(a.createdAt)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ForYou({ stories, outletCount }: { stories: StoryCard[]; outletCount: number }) {
  return (
    <section aria-labelledby="for-you">
      <h2 id="for-you" className="font-display text-2xl font-semibold">
        Stories for you
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        From {plural(outletCount, "followed outlet")} and your topics.{" "}
        <Link href="/sources" className="link">
          Choose outlets
        </Link>
      </p>
      {stories.length ? (
        <StoryList stories={stories} />
      ) : (
        <p className="mt-6 border-y py-8 text-muted-foreground">
          Follow some outlets or topics and their stories will show up here.
        </p>
      )}
    </section>
  );
}

export function SignInToFollow() {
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

export function Following(props: {
  stories: StoryCard[];
  outletCount: number;
  topics: string[];
  alerts: Alert[];
}) {
  return (
    <div className="grid gap-12 lg:grid-cols-[1fr_20rem]">
      <div className="order-last min-w-0 lg:order-first">
        <ForYou stories={props.stories} outletCount={props.outletCount} />
      </div>
      <div className="space-y-10">
        <Alerts alerts={props.alerts} />
        <Topics topics={props.topics} />
      </div>
    </div>
  );
}
