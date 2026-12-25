const DEFAULT_BASE = "https://facets.adityamer.dev";

const LABELS = {
  "far-left": "Far left",
  left: "Left",
  "center-left": "Lean left",
  center: "Center",
  "center-right": "Lean right",
  right: "Right",
  "far-right": "Far right",
  "very-high": "Very high",
  high: "High",
  mixed: "Mixed",
  low: "Low",
  "very-low": "Very low",
  independent: "Independent",
  media_conglomerate: "Media group",
  corporation: "Private or corporate",
  government: "Public or state funded",
};
const label = (value) => LABELS[value] ?? "Not rated";

/** Builds an element from text and nodes, so nothing from the server is parsed as HTML. */
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

const link = (href, text) => el("a", { href, target: "_blank", rel: "noreferrer" }, text);

function show(...nodes) {
  document.getElementById("root").replaceChildren(...nodes);
}

async function getBase() {
  const { apiBase } = await chrome.storage.sync.get({ apiBase: DEFAULT_BASE });
  return apiBase || DEFAULT_BASE;
}

async function currentHost() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = tab?.url && URL.canParse(tab.url) ? new URL(tab.url) : null;
  return url && /^https?:$/.test(url.protocol) ? url.hostname.replace(/^www\./, "") : null;
}

async function load() {
  const base = await getBase();
  document.getElementById("base").value = base;

  const host = await currentHost();
  if (!host) return show(el("p", {}, "Open a news site to see its rating."));

  show(el("p", {}, `Looking up ${host}…`));
  try {
    const res = await fetch(`${base}/api/outlets?domain=${encodeURIComponent(host)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { outlet } = await res.json();
    if (!outlet) {
      return show(
        el("h1", {}, host),
        el("p", {}, "Facets does not track this site."),
        link(`${base}/sources`, "See the sites we track"),
      );
    }
    const row = (name, value) => [el("dt", {}, name), el("dd", {}, label(value))];
    show(
      el("h1", {}, outlet.name),
      el(
        "dl",
        {},
        ...row("Leaning", outlet.biasLabel),
        ...row("Factuality", outlet.factuality),
        ...row("Ownership", outlet.ownership),
      ),
      link(`${base}/methodology`, "How ratings work"),
    );
  } catch (e) {
    console.error(e);
    show(el("p", {}, "The rating could not be loaded. Please try again later."));
  }
}

document.getElementById("server").addEventListener("submit", async (event) => {
  event.preventDefault();
  const { origin } = new URL(document.getElementById("base").value);
  const granted = await chrome.permissions.request({ origins: [`${origin}/*`] });
  if (!granted) return;
  await chrome.storage.sync.set({ apiBase: origin });
  void load();
});

void load();
