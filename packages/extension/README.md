# Facets browser extension

Shows how Facets rates the news site in the current tab. It sends the site's host name to
`GET /api/outlets?domain=…` when you open the popup, and nothing at any other time.

## Try it

1. Open `chrome://extensions` (or `edge://extensions`) and turn on Developer mode.
2. Choose **Load unpacked** and select this folder.
3. Open a news site and click the Facets icon.

To use your own server, open "Use another Facets server" in the popup and enter its address,
such as `http://localhost:3000`. The browser asks for permission to contact it.
