# Contributing

Bug reports, outlet corrections and code are all welcome.

## Suggest an outlet or a rating

Open an issue, or edit `src/core/outletCatalogue.ts` in a pull request. Please include:

- a working public RSS feed, for a new outlet;
- the outlet's country and owner; and
- links that support the bias and factuality rating, such as its own editorial statements, reporting about it, or corrections and press-regulator rulings.

Do not copy ratings from AllSides, Ad Fontes or Media Bias/Fact Check. Their terms do not allow it.

## Change the code

1. Set up the project with [docs/LOCAL_DEV.md](docs/LOCAL_DEV.md).
2. Make the change on a branch, with a test when behaviour changes.
3. Run the same checks as CI:

   ```bash
   vp check
   pnpm run typecheck
   pnpm run test:run
   pnpm run build
   ```

Contributions are accepted under the Apache 2.0 license.
