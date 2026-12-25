# Facets Bias Checker (MV3)

Chrome/Edge extension: current-tab domain → Facets bias/factuality via `GET /api/outlets?domain=…`.

## Load unpacked

1. Deploy or run Facets (`bun run dev`).
2. Chrome → `chrome://extensions` → Developer mode → **Load unpacked** → select this folder (`packages/extension`).
3. Open a news site → click the toolbar icon. Set API base to `http://localhost:3000` for local.

## Notes

- Only catalogs seeded outlets (India-focused list).
- No content scraping; domain lookup only.
