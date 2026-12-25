/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as account from "../account.js";
import type * as alerts from "../alerts.js";
import type * as crons from "../crons.js";
import type * as disputes from "../disputes.js";
import type * as follows from "../follows.js";
import type * as http from "../http.js";
import type * as ingest from "../ingest.js";
import type * as ingestStore from "../ingestStore.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_biasScale from "../lib/biasScale.js";
import type * as lib_blindspotFormula from "../lib/blindspotFormula.js";
import type * as lib_catalogMix from "../lib/catalogMix.js";
import type * as lib_cluster from "../lib/cluster.js";
import type * as lib_env from "../lib/env.js";
import type * as lib_exa from "../lib/exa.js";
import type * as lib_externalRatings from "../lib/externalRatings.js";
import type * as lib_feed from "../lib/feed.js";
import type * as lib_feedParse from "../lib/feedParse.js";
import type * as lib_headline from "../lib/headline.js";
import type * as lib_llm from "../lib/llm.js";
import type * as lib_outletFromUrl from "../lib/outletFromUrl.js";
import type * as lib_slug from "../lib/slug.js";
import type * as lib_storyRollup from "../lib/storyRollup.js";
import type * as lib_text from "../lib/text.js";
import type * as lib_time from "../lib/time.js";
import type * as lib_tokenWeights from "../lib/tokenWeights.js";
import type * as lib_topics from "../lib/topics.js";
import type * as lib_usage from "../lib/usage.js";
import type * as lib_verdict from "../lib/verdict.js";
import type * as maintenance from "../maintenance.js";
import type * as newsletter from "../newsletter.js";
import type * as outlets from "../outlets.js";
import type * as seed from "../seed.js";
import type * as seedData from "../seedData.js";
import type * as stories from "../stories.js";
import type * as storyCompare from "../storyCompare.js";
import type * as topics from "../topics.js";
import type * as usage from "../usage.js";
import type * as verifications from "../verifications.js";
import type * as verify from "../verify.js";

import type { ApiFromModules, FilterApi, FunctionReference } from "convex/server";

declare const fullApi: ApiFromModules<{
  account: typeof account;
  alerts: typeof alerts;
  crons: typeof crons;
  disputes: typeof disputes;
  follows: typeof follows;
  http: typeof http;
  ingest: typeof ingest;
  ingestStore: typeof ingestStore;
  "lib/auth": typeof lib_auth;
  "lib/biasScale": typeof lib_biasScale;
  "lib/blindspotFormula": typeof lib_blindspotFormula;
  "lib/catalogMix": typeof lib_catalogMix;
  "lib/cluster": typeof lib_cluster;
  "lib/env": typeof lib_env;
  "lib/exa": typeof lib_exa;
  "lib/externalRatings": typeof lib_externalRatings;
  "lib/feed": typeof lib_feed;
  "lib/feedParse": typeof lib_feedParse;
  "lib/headline": typeof lib_headline;
  "lib/llm": typeof lib_llm;
  "lib/outletFromUrl": typeof lib_outletFromUrl;
  "lib/slug": typeof lib_slug;
  "lib/storyRollup": typeof lib_storyRollup;
  "lib/text": typeof lib_text;
  "lib/time": typeof lib_time;
  "lib/tokenWeights": typeof lib_tokenWeights;
  "lib/topics": typeof lib_topics;
  "lib/usage": typeof lib_usage;
  "lib/verdict": typeof lib_verdict;
  maintenance: typeof maintenance;
  newsletter: typeof newsletter;
  outlets: typeof outlets;
  seed: typeof seed;
  seedData: typeof seedData;
  stories: typeof stories;
  storyCompare: typeof storyCompare;
  topics: typeof topics;
  usage: typeof usage;
  verifications: typeof verifications;
  verify: typeof verify;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<typeof fullApi, FunctionReference<any, "public">>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<typeof fullApi, FunctionReference<any, "internal">>;

export declare const components: {};
