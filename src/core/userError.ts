/** Carries a message written for readers. Anything else thrown is an internal failure. */
export class UserError extends Error {
  override name = "UserError";
}
