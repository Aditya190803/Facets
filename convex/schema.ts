import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

/** One entry per outlet covering a story, copied onto the story so new articles need no joins. */
export const storySource = v.object({
  outletId: v.string(),
  name: v.string(),
  biasLabel: v.string(),
  factuality: v.string(),
  country: v.optional(v.string()),
  title: v.string(),
});

/** What list pages show about a story. */
export const storyCard = v.object({
  id: v.id("storyClusters"),
  slug: v.string(),
  title: v.string(),
  firstSeenAt: v.number(),
  lastUpdatedAt: v.number(),
  outletCount: v.number(),
  articleCount: v.number(),
  biasSpread: v.record(v.string(), v.number()),
  topics: v.array(v.string()),
  countries: v.array(v.string()),
  blindspotSide: v.union(v.literal("left"), v.literal("right"), v.null()),
  blindspotReason: v.union(v.string(), v.null()),
  /** The first few outlets, for display. */
  sourceNames: v.array(v.string()),
});

export default defineSchema({
  outlets: defineTable({
    externalId: v.string(),
    name: v.string(),
    domain: v.string(),
    biasLabel: v.string(),
    factuality: v.string(),
    ratingSource: v.optional(v.string()),
    ownershipCategory: v.optional(v.string()),
    country: v.optional(v.string()),
  })
    .index("by_externalId", ["externalId"])
    .index("by_domain", ["domain"]),

  feeds: defineTable({
    externalId: v.string(),
    outletId: v.id("outlets"),
    url: v.string(),
    pollIntervalSec: v.number(),
    lastEtag: v.optional(v.string()),
    lastModified: v.optional(v.string()),
    lastFetchedAt: v.optional(v.number()),
    lastError: v.optional(v.string()),
    failCount: v.optional(v.number()),
    /** Hashes of recently ingested items, so unchanged feeds cost no article reads. */
    seen: v.optional(v.array(v.string())),
    enabled: v.boolean(),
  })
    .index("by_externalId", ["externalId"])
    .index("by_url", ["url"]),

  articles: defineTable({
    feedId: v.id("feeds"),
    outletId: v.id("outlets"),
    guid: v.string(),
    url: v.string(),
    title: v.string(),
    summary: v.optional(v.string()),
    publishedAt: v.optional(v.number()),
    fetchedAt: v.number(),
    contentHash: v.string(),
  })
    .index("by_feed_guid", ["feedId", "guid"])
    .index("by_url", ["url"])
    .index("by_published", ["publishedAt"]),

  storyClusters: defineTable({
    canonicalTitle: v.string(),
    slug: v.string(),
    firstSeenAt: v.number(),
    lastUpdatedAt: v.number(),
    blindspotSide: v.optional(v.string()),
    blindspotReason: v.optional(v.string()),
    biasCompareSummary: v.optional(v.string()),
    biasCompareAt: v.optional(v.number()),
    /** Outlet count when the comparison was written; it is redone once coverage grows. */
    biasCompareOutlets: v.optional(v.number()),
    /** Unused; older rows have it until `maintenance:rebuildStories` clears it. */
    searchText: v.optional(v.string()),
    // Rollup fields, maintained by lib/storyRollup. Optional because older rows lack them.
    multiSource: v.optional(v.boolean()),
    outletCount: v.optional(v.number()),
    articleCount: v.optional(v.number()),
    biasSpread: v.optional(v.record(v.string(), v.number())),
    sources: v.optional(v.array(storySource)),
    topics: v.optional(v.array(v.string())),
    countries: v.optional(v.array(v.string())),
    enrichedAt: v.optional(v.number()),
  })
    .index("by_slug", ["slug"])
    .index("by_lastUpdated", ["lastUpdatedAt"])
    .index("by_multi", ["multiSource", "lastUpdatedAt"])
    .index("by_blindspot", ["blindspotSide", "lastUpdatedAt"]),

  /**
   * Small copy of each story for search and grouping. Convex bills whole documents, and
   * these run for every new article.
   */
  storyIndex: defineTable({
    storyId: v.id("storyClusters"),
    slug: v.string(),
    title: v.string(),
    /** Up to 12 headlines, one per line. */
    headlines: v.string(),
    day: v.string(),
    multiSource: v.boolean(),
    outletCount: v.number(),
    updatedAt: v.number(),
  })
    .index("by_story", ["storyId"])
    .index("by_slug", ["slug"])
    .index("by_multi", ["multiSource", "updatedAt"])
    .searchIndex("search_headlines", {
      searchField: "headlines",
      filterFields: ["day", "multiSource"],
    }),

  /** One document holding every listed story, rewritten after a feed run that changed something. */
  feedSnapshot: defineTable({
    stories: v.array(v.object({ card: storyCard, outletIds: v.array(v.string()) })),
  }),

  /** Old slugs of stories that were merged, so shared links keep working. */
  storyRedirects: defineTable({
    slug: v.string(),
    storyId: v.id("storyClusters"),
  })
    .index("by_slug", ["slug"])
    .index("by_story", ["storyId"]),

  storyArticles: defineTable({
    storyId: v.id("storyClusters"),
    articleId: v.id("articles"),
    relevanceScore: v.optional(v.number()),
  })
    .index("by_story", ["storyId"])
    .index("by_article", ["articleId"]),

  userFollows: defineTable({
    userId: v.string(),
    outletId: v.id("outlets"),
  })
    .index("by_user", ["userId"])
    .index("by_user_outlet", ["userId", "outletId"]),

  userBiasProfile: defineTable({
    userId: v.string(),
    selfReportedLean: v.optional(v.string()),
    updatedAt: v.number(),
  }).index("by_user", ["userId"]),

  userTopicFollows: defineTable({
    userId: v.string(),
    topic: v.string(),
    createdAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_user_topic", ["userId", "topic"]),

  verifications: defineTable({
    userId: v.optional(v.string()),
    storyId: v.optional(v.id("storyClusters")),
    slug: v.optional(v.string()),
    contentHash: v.string(),
    veracity: v.string(),
    confidence: v.number(),
    resultJson: v.string(),
    createdAt: v.number(),
    /** Set on rows whose slug is unguessable; those are readable by anyone with the link. */
    shareable: v.optional(v.boolean()),
  })
    .index("by_user", ["userId"])
    .index("by_user_created", ["userId", "createdAt"])
    .index("by_contentHash", ["contentHash"])
    .index("by_slug", ["slug"]),

  /** Fair-use counters: `verify:<userId>` and `verify:*`, one row per UTC day. */
  usage: defineTable({
    key: v.string(),
    day: v.string(),
    count: v.number(),
  })
    .index("by_key_day", ["key", "day"])
    .index("by_day", ["day"]),

  ratingDisputes: defineTable({
    userId: v.string(),
    outletDomain: v.string(),
    outletExternalId: v.optional(v.string()),
    proposedBias: v.optional(v.string()),
    proposedFactuality: v.optional(v.string()),
    note: v.string(),
    status: v.string(), // open | applied | rejected
    createdAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_status", ["status", "createdAt"]),

  topicAlerts: defineTable({
    userId: v.string(),
    topic: v.string(),
    storyId: v.id("storyClusters"),
    storySlug: v.string(),
    storyTitle: v.string(),
    createdAt: v.number(),
    readAt: v.optional(v.number()),
  })
    .index("by_user", ["userId", "createdAt"])
    .index("by_user_story_topic", ["userId", "storyId", "topic"]),

  newsletterSubs: defineTable({
    userId: v.string(),
    email: v.optional(v.string()),
    enabled: v.boolean(),
    updatedAt: v.number(),
    unsubscribeToken: v.optional(v.string()),
    lastSentWeek: v.optional(v.string()),
  })
    .index("by_user", ["userId"])
    .index("by_token", ["unsubscribeToken"]),

  newsletterDigests: defineTable({
    weekKey: v.string(),
    bodyJson: v.string(),
    createdAt: v.number(),
    sentAt: v.optional(v.number()),
    sendStatus: v.optional(v.string()), // stored | sent | partial | skipped_no_key
  }).index("by_weekKey", ["weekKey"]),
});
