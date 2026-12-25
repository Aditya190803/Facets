// Keep worker alive lightly; no persistent network.
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.sync.get({ apiBase: "https://facets.adityamer.dev" }, () => {});
});
