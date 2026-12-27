"use server";

import { auth, currentUser } from "@clerk/nextjs/server";
import { refresh, updateTag } from "next/cache";
import { UserError } from "@/core/userError";
import { getDb } from "@/db/client";
import type { ActionResult } from "@/lib/actionResult";
import { TAGS } from "@/lib/tags";
import { deleteUserData } from "@/server/account";
import { markAlertsRead } from "@/server/alerts";
import { submitDispute } from "@/server/disputes";
import { followTopic, setFollowing, unfollowTopic } from "@/server/follows";
import { subscribe, unsubscribe } from "@/server/newsletter";
import { compareFraming } from "@/server/storyCompare";
import { removeVerification } from "@/server/verifications";
import { factCheck } from "@/server/verify";

/*
 * Every export here is a public endpoint: anyone can POST any arguments to it. Who is
 * calling comes only from the session, and arguments are checked before use.
 */

/** Runs a job as the signed-in reader. Next.js hides thrown messages, so errors are returned. */
async function asReader<T>(job: (userId: string) => Promise<T>): Promise<ActionResult<T>> {
  try {
    const { userId } = await auth();
    if (!userId) throw new UserError("Please sign in to continue.");
    return { ok: true, value: await job(userId) };
  } catch (e) {
    if (e instanceof UserError) return { ok: false, error: e.message };
    console.error("action failed", e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

function text(value: unknown): string {
  if (typeof value !== "string") throw new UserError("That request was not valid.");
  return value.replaceAll("\0", "");
}
function rowId(value: unknown): number {
  if (!Number.isInteger(value) || (value as number) < 1 || (value as number) > 2 ** 31 - 1) {
    throw new UserError("That request was not valid.");
  }
  return value as number;
}

export async function setFollowingAction(outletId: string, following: boolean) {
  return asReader(async (userId) => {
    await setFollowing(getDb(), userId, text(outletId), following === true);
  });
}

export async function followTopicAction(topic: string) {
  return asReader(async (userId) => {
    await followTopic(getDb(), userId, text(topic));
    refresh();
  });
}

export async function unfollowTopicAction(topic: string) {
  return asReader(async (userId) => {
    await unfollowTopic(getDb(), userId, text(topic));
    refresh();
  });
}

/** Marks one alert read, or all of them when no id is given. */
export async function markAlertsReadAction(id?: number) {
  return asReader(async (userId) => {
    await markAlertsRead(getDb(), userId, id === undefined ? undefined : rowId(id));
  });
}

export async function setSubscriptionAction(enabled: boolean) {
  return asReader(async (userId) => {
    if (enabled === true) {
      const email = (await currentUser())?.primaryEmailAddress;
      await subscribe(
        getDb(),
        userId,
        email
          ? { address: email.emailAddress, verified: email.verification?.status === "verified" }
          : null,
      );
    } else {
      await unsubscribe(getDb(), userId);
    }
    refresh();
  });
}

export async function submitDisputeAction(input: {
  outletDomain: string;
  proposedBias?: string;
  note: string;
}) {
  return asReader(async (userId) => {
    await submitDispute(getDb(), userId, {
      outletDomain: text(input?.outletDomain),
      proposedBias: input.proposedBias === undefined ? undefined : text(input.proposedBias),
      note: text(input.note),
    });
    refresh();
  });
}

export async function deleteMyDataAction() {
  return asReader(async (userId) => {
    await deleteUserData(getDb(), userId);
    refresh();
  });
}

/** Returns the slug of the result page. */
export async function factCheckAction(content: string) {
  return asReader((userId) => factCheck(getDb(), userId, text(content)));
}

export async function removeFactCheckAction(id: number) {
  return asReader((userId) => removeVerification(getDb(), userId, rowId(id)));
}

export async function compareFramingAction(slug: string) {
  return asReader(async (userId) => {
    const name = text(slug);
    const summary = await compareFraming(getDb(), userId, name);
    updateTag(TAGS.story(name));
    return summary;
  });
}
