export const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>site2api · Live tool demo</title>
<link rel="stylesheet" href="/demo.css">
<script defer src="/demo.js"></script>
</head>
<body>
<main>
  <header class="mast"><strong>site<span>2</span>api</strong><span class="tag">LIVE TOOL DEMO</span></header>
  <p class="eyebrow">FROM WEB REQUEST TO MCP</p>
  <h1>Record once.<br><em>Call it again.</em></h1>
  <p class="intro">A sample shop became a read-only MCP tool. Give it a search it hasn’t seen yet and inspect the actual response.</p>
  <ol class="steps" aria-label="How the tool was created">
    <li><span>01 / SAMPLED</span><b>keyboard · hub</b></li>
    <li><span>02 / VERIFIED</span><b>Response shape matched</b></li>
    <li><span>03 / READY</span><b>search_products</b></li>
  </ol>
  <section class="panel" aria-labelledby="try-title">
    <div class="panel-head"><h2 id="try-title">Try a new input</h2><span>READ ONLY</span></div>
    <form id="search">
      <label for="query">Product search</label>
      <div class="controls">
        <input id="query" name="q" value="desk lamp" maxlength="80" required autocomplete="off">
        <button type="submit">Call MCP tool <span aria-hidden="true">↗</span></button>
      </div>
    </form>
    <p id="status" role="status">Ready. Click to run a real MCP call.</p>
    <ul id="results" hidden></ul>
    <details id="raw" hidden><summary>Inspect the response</summary><pre id="payload"></pre></details>
    <noscript>Enable JavaScript to try the interactive demo.</noscript>
  </section>
  <footer>Synthetic catalog · No login · No model API key</footer>
</main>
</body>
</html>`;

export const css = `
:root{color-scheme:dark;font:16px/1.5 system-ui,sans-serif;color:#f0f4f2;background:#0b100e;--mint:#93f4ba;--muted:#abbbb1;--edge:#34463c}
*{box-sizing:border-box}
body{margin:0;background:radial-gradient(ellipse at 72% -10%,#203d2e,transparent 62%)}
main{max-width:820px;margin:auto;padding:22px clamp(18px,5vw,44px) 32px}
.mast{display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--edge);padding-bottom:13px}
.mast strong{font:700 24px ui-monospace,monospace;letter-spacing:-.05em}
.mast strong span,em,.eyebrow{color:var(--mint)}
.tag,.eyebrow,.steps span,.panel-head span{font:700 12px ui-monospace,monospace;letter-spacing:.12em}
.tag,.panel-head span{border:1px solid var(--edge);border-radius:4px;padding:5px 8px;color:var(--muted)}
.eyebrow{margin:27px 0 8px}
h1{font-size:clamp(2.8rem,9vw,5rem);line-height:.98;letter-spacing:-.065em;margin:0}
em{font-style:normal}
.intro{color:var(--muted);max-width:52ch;margin:15px 0 19px}
.steps{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));padding:0;margin:0 0 18px;list-style:none;gap:7px}
.steps li{padding:10px 12px;background:#131e18;border:1px solid var(--edge);border-radius:7px}
.steps span{display:block;color:var(--mint);margin-bottom:2px}
.steps b{font-size:.88rem;overflow-wrap:anywhere}
.panel{border:1px solid var(--edge);border-radius:13px;padding:14px 17px;background:#111a15}
.panel-head{display:flex;justify-content:space-between;align-items:center;gap:8px}
h2{line-height:1.2;margin:0;font-size:1.15rem}
label{display:block;color:var(--muted);margin:9px 0 3px;font-size:.86rem}
.controls{display:flex;gap:7px}
input,button{font:inherit;padding:8px 11px;border-radius:7px;min-height:44px}
input{flex:1;min-width:0;background:#0b100e;border:1px solid var(--edge);color:#f0f4f2}
button{color:#102418;background:var(--mint);border:1px solid transparent;font-weight:750;cursor:pointer}
button:disabled{opacity:.75;cursor:wait}
:focus-visible{outline:2px solid #e6fbec;outline-offset:3px}
#status,footer{color:var(--muted);font-size:.86rem}
#status{margin:8px 0 0}
footer{margin-top:13px}
#results{padding-left:22px;margin:7px 0}
summary{cursor:pointer;color:var(--mint);font-size:.86rem}
pre{overflow:auto;background:#0b100e;padding:9px;border-radius:5px}
@media(max-width:480px){.steps li{padding:7px}.steps span{font-size:.61rem;letter-spacing:.04em}.steps b{font-size:.73rem}.panel{padding:11px}.tag,.panel-head span{font-size:.63rem}}
`;

export const scriptFor = (endpoint: string) => `
const form = document.querySelector('#search');
const query = document.querySelector('#query');
const status = document.querySelector('#status');
const results = document.querySelector('#results');
const raw = document.querySelector('#raw');
const payload = document.querySelector('#payload');
const button = form.querySelector('button');
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const q = query.value.trim();
  if (!q) {
    status.textContent = 'Enter a product name.';
    query.focus();
    return;
  }
  button.disabled = true;
  results.hidden = true;
  raw.hidden = true;
  status.textContent = 'Calling search_products…';
  try {
    const response = await fetch(${JSON.stringify(endpoint + '?')} + new URLSearchParams({ q }), { signal: AbortSignal.timeout(14000) });
    const data = await response.json();
    if (!response.ok) {
      status.textContent = data.error || 'Search failed. Try again.';
      return;
    }
    results.replaceChildren(...data.results.map((item) => {
      const row = document.createElement('li');
      row.textContent = item.name + ' · $' + item.price;
      return row;
    }));
    results.hidden = data.results.length === 0;
    raw.hidden = false;
    raw.open = false;
    payload.textContent = data.status + '\\n' + JSON.stringify({ results: data.results }, null, 2);
    status.textContent = data.status + (data.results.length ? ' · ' + data.results.length + ' found' : ' · No products found. Try “lamp” or “hub”.');
  } catch {
    status.textContent = 'Could not reach the demo. Try again.';
  } finally {
    button.disabled = false;
  }
});
`;

export const js = scriptFor("/search");
