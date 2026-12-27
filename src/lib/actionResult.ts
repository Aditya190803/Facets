import { UserError } from "@/core/userError";

export type ActionResult<T> = { ok: true; value: T } | { ok: false; error: string };

/** Turns a server action's result back into a value, or an error `errorMessage` can show. */
export async function unwrap<T>(result: Promise<ActionResult<T>>): Promise<T> {
  const settled = await result;
  if (!settled.ok) throw new UserError(settled.error);
  return settled.value;
}
