import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";

export type { StoryCard } from "../../convex/lib/feed";
export type Story = NonNullable<FunctionReturnType<typeof api.stories.getBySlug>>;
export type Outlet = FunctionReturnType<typeof api.outlets.list>[number];
