import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";

export type StoryCard = FunctionReturnType<typeof api.stories.list>[number];
export type Story = NonNullable<FunctionReturnType<typeof api.stories.getBySlug>>;
export type Outlet = FunctionReturnType<typeof api.outlets.list>[number];
