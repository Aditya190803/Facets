import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval("ingest feed rss then exa", { minutes: 15 }, internal.feedPoll.ingestFeed);
// Weekly Monday 08:00 UTC — blindspot digest (Resend if RESEND_API_KEY set)
crons.weekly(
  "blindspot newsletter digest",
  { dayOfWeek: "monday", hourUTC: 8, minuteUTC: 0 },
  internal.newsletter.weeklyRun,
);

export default crons;
