import type { storyBySlug } from "@/server/stories";

export type { StoryCard } from "@/core/feed";
export type { Outlet } from "@/server/outlets";
export type Story = NonNullable<Awaited<ReturnType<typeof storyBySlug>>>;
