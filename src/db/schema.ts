import { sql, type SQL } from "drizzle-orm";
import {
  boolean,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

/** A timestamptz column read and written as epoch milliseconds, which is what the app uses. */
const time = customType<{ data: number; driverData: string | Date }>({
  dataType: () => "timestamp with time zone",
  toDriver: (ms) => new Date(ms).toISOString(),
  fromDriver: (value) => new Date(value).getTime(),
});

const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });

const id = () => integer().primaryKey().generatedByDefaultAsIdentity();

/** One entry per outlet covering a story, copied onto the story so new articles need no joins. */
export type StorySource = {
  outletId: string;
  name: string;
  biasLabel: string;
  factuality: string;
  country: string | null;
  title: string;
};

export type DigestStory = { slug: string; title: string; reason: string | null };
export type DigestBody = { leftBlindspots: DigestStory[]; rightBlindspots: DigestStory[] };

export const outlets = pgTable(
  "outlets",
  {
    /** The id used in the catalogue, such as "the-hindu". */
    id: text().primaryKey(),
    name: text().notNull(),
    domain: text().notNull(),
    biasLabel: text().notNull(),
    factuality: text().notNull(),
    ratingSource: text().notNull(),
    ownership: text(),
    country: text(),
  },
  (t) => [index().on(t.domain)],
);

/** Polling state. Every outlet has one feed. */
export const feeds = pgTable("feeds", {
  outletId: text()
    .primaryKey()
    .references(() => outlets.id, { onDelete: "cascade" }),
  url: text().notNull(),
  enabled: boolean().notNull(),
  etag: text(),
  lastModified: text(),
  lastFetchedAt: time(),
  lastError: text(),
  failCount: integer().notNull().default(0),
  /** Hashes of recently ingested items, so unchanged feeds cost no article reads. */
  seen: text().array().notNull().default([]),
});

export const stories = pgTable(
  "stories",
  {
    id: id(),
    slug: text().notNull().unique(),
    title: text().notNull(),
    firstSeenAt: time().notNull(),
    lastUpdatedAt: time().notNull(),
    // Derived from the sources by server/grouping.
    outletCount: integer().notNull(),
    articleCount: integer().notNull(),
    sources: jsonb().$type<StorySource[]>().notNull(),
    biasSpread: jsonb().$type<Record<string, number>>().notNull(),
    topics: text().array().notNull(),
    countries: text().array().notNull(),
    blindspotSide: text({ enum: ["left", "right"] }),
    blindspotReason: text(),
    /** Up to 12 headlines, one per line. */
    headlines: text().notNull(),
    /** Stemmed words of those headlines, used to find the story a new article belongs to. */
    tokens: text().array().notNull(),
    search: tsvector()
      .notNull()
      .generatedAlwaysAs((): SQL => sql`to_tsvector('english', ${stories.headlines})`),
    comparison: text(),
    /** Outlet count when the comparison was written; it is redone once coverage grows. */
    comparisonOutlets: integer(),
    /** When Exa was last asked for more coverage. */
    enrichedAt: time(),
  },
  (t) => [
    index().on(t.lastUpdatedAt),
    index("stories_listed_idx")
      .on(t.lastUpdatedAt)
      .where(sql`${t.outletCount} > 1`),
    index("stories_blindspot_idx")
      .on(t.blindspotSide, t.lastUpdatedAt)
      .where(sql`${t.blindspotSide} is not null`),
    index("stories_search_idx")
      .using("gin", t.search)
      .where(sql`${t.outletCount} > 1`),
    index("stories_tokens_idx").using("gin", t.tokens),
  ],
);

export const articles = pgTable(
  "articles",
  {
    id: id(),
    storyId: integer()
      .notNull()
      .references(() => stories.id, { onDelete: "cascade" }),
    outletId: text()
      .notNull()
      .references(() => outlets.id, { onDelete: "cascade" }),
    guid: text().notNull(),
    url: text().notNull().unique(),
    title: text().notNull(),
    summary: text(),
    publishedAt: time(),
    fetchedAt: time().notNull(),
  },
  (t) => [unique().on(t.outletId, t.guid), index().on(t.storyId)],
);

/** Old slugs of stories that were merged, so shared links keep working. */
export const storyRedirects = pgTable(
  "story_redirects",
  {
    slug: text().primaryKey(),
    storyId: integer()
      .notNull()
      .references(() => stories.id, { onDelete: "cascade" }),
  },
  (t) => [index().on(t.storyId)],
);

// Everything below holds people's data. `userId` is the Clerk user id.

export const outletFollows = pgTable(
  "outlet_follows",
  {
    userId: text().notNull(),
    outletId: text()
      .notNull()
      .references(() => outlets.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.outletId] })],
);

export const topicFollows = pgTable(
  "topic_follows",
  {
    userId: text().notNull(),
    topic: text().notNull(),
    createdAt: time().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.topic] })],
);

export const topicAlerts = pgTable(
  "topic_alerts",
  {
    id: id(),
    userId: text().notNull(),
    topic: text().notNull(),
    storyId: integer()
      .notNull()
      .references(() => stories.id, { onDelete: "cascade" }),
    createdAt: time().notNull(),
    readAt: time(),
  },
  (t) => [unique().on(t.userId, t.storyId, t.topic), index().on(t.storyId)],
);

/** Fact-checks. The slug is unguessable, and anyone who has it can read the result. */
export const verifications = pgTable(
  "verifications",
  {
    id: id(),
    userId: text().notNull(),
    slug: text().notNull().unique(),
    /** Hash of the submitted text, to reuse a result for a day. */
    contentHash: text().notNull(),
    claim: text().notNull(),
    articleUrl: text(),
    veracity: text().notNull(),
    confidence: integer().notNull(),
    explanation: text().notNull(),
    correctedInfo: text(),
    sources: jsonb().$type<{ name: string; url: string }[]>().notNull(),
    createdAt: time().notNull(),
  },
  (t) => [index().on(t.userId, t.createdAt)],
);

/** AI requests per UTC day: one row per person, and one for the whole site. */
export const usage = pgTable(
  "usage",
  {
    day: date({ mode: "string" }).notNull(),
    key: text().notNull(),
    count: integer().notNull(),
  },
  (t) => [primaryKey({ columns: [t.day, t.key] })],
);

export const ratingDisputes = pgTable(
  "rating_disputes",
  {
    id: id(),
    userId: text().notNull(),
    outletId: text()
      .notNull()
      .references(() => outlets.id, { onDelete: "cascade" }),
    proposedBias: text(),
    note: text().notNull(),
    status: text({ enum: ["open", "applied", "rejected"] }).notNull(),
    createdAt: time().notNull(),
  },
  (t) => [index().on(t.userId), index().on(t.status, t.createdAt)],
);

export const newsletterSubs = pgTable("newsletter_subs", {
  userId: text().primaryKey(),
  email: text().notNull(),
  enabled: boolean().notNull(),
  unsubscribeToken: uuid().notNull().unique().defaultRandom(),
  updatedAt: time().notNull(),
  lastSentWeek: text(),
});

export const newsletterDigests = pgTable("newsletter_digests", {
  weekKey: text().primaryKey(),
  body: jsonb().$type<DigestBody>().notNull(),
  createdAt: time().notNull(),
});

/** A lease per scheduled job, so overlapping runs do not repeat work. */
export const jobLeases = pgTable("job_leases", {
  job: text().primaryKey(),
  owner: uuid().notNull(),
  expiresAt: time().notNull(),
});
