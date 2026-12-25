const DEFAULT_API = "https://facets.adityamer.dev";

function hostFromUrl(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function render(el, html) {
  el.innerHTML = html;
}

async function getApiBase() {
  const { apiBase } = await chrome.storage.sync.get({ apiBase: DEFAULT_API });
  return (apiBase || DEFAULT_API).replace(/\/$/, "");
}

async function load() {
  const root = document.getElementById("root");
  const input = document.getElementById("apiBase");
  const base = await getApiBase();
  input.value = base;

  document.getElementById("saveBase").onclick = async () => {
    const v = input.value.trim().replace(/\/$/, "") || DEFAULT_API;
    await chrome.storage.sync.set({ apiBase: v });
    load();
  };

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const domain = hostFromUrl(tab?.url || "");
  if (!domain) {
    render(root, `<p class="muted">Open a news article tab first.</p>`);
    return;
  }

  render(root, `<p class="muted">Looking up <code>${domain}</code>…</p>`);
  try {
    const res = await fetch(`${base}/api/outlets?domain=${encodeURIComponent(domain)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const o = data.outlet;
    if (!o) {
      render(
        root,
        `<p><strong>${domain}</strong></p>
         <p class="muted">Not in Facets outlet catalog yet.</p>
         <p><a href="${base}/methodology" target="_blank" rel="noreferrer">Methodology</a></p>`,
      );
      return;
    }
    render(
      root,
      `<h1>${o.name}</h1>
       <p><span class="badge">${o.biasLabel}</span></p>
       <dl>
         <dt>Domain</dt><dd>${o.domain}</dd>
         <dt>Factuality</dt><dd>${o.factuality}</dd>
         <dt>Ownership</dt><dd>${o.ownershipCategory || "—"}</dd>
       </dl>
       <p style="margin-top:10px">
         <a href="${base}/feed" target="_blank" rel="noreferrer">Open Facets feed</a>
       </p>`,
    );
  } catch (e) {
    render(root, `<p class="muted">Lookup failed: ${e instanceof Error ? e.message : e}</p>`);
  }
}

load();
