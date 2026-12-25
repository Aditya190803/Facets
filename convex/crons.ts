import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval("poll feeds", { minutes: 30 }, internal.ingest.run);
crons.daily("prune old data", { hourUTC: 3, minuteUTC: 30 }, internal.maintenance.prune, {});
crons.weekly(
  "blindspot newsletter",
  { dayOfWeek: "monday", hourUTC: 8, minuteUTC: 0 },
  internal.newsletter.weeklyRun,
);

export default crons;
