// Rendering subset of https://github.com/patrickdappollonio/claude-plugins/blob/a41008926b0ab90d48a71349dc07745e6a111113/extras/visual-docs/server/assets/app.js
(() => {
  'use strict';
  let currentViewMode = null;



  const svgIcon = (inner) =>
    `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

  const ICON = {
    comment: svgIcon('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>'),
    sun: svgIcon('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    moon: svgIcon('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'),
    chevronLeft: svgIcon('<polyline points="15 6 9 12 15 18"/>'),
    chevronRight: svgIcon('<polyline points="9 6 15 12 9 18"/>'),
    close: svgIcon('<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>'),
    doc: svgIcon('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>'),
    folder: svgIcon('<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>'),
    help: svgIcon('<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/>'),
    check: svgIcon('<polyline points="20 6 9 17 4 12"/>'),
    text: svgIcon('<polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/>'),
    list: svgIcon('<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>'),
    expand: svgIcon('<polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/>'),
    plus: svgIcon('<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>'),
    minus: svgIcon('<line x1="5" y1="12" x2="19" y2="12"/>'),
    clock: svgIcon('<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/>'),
    code: svgIcon('<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>'),
    printer: svgIcon('<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>'),
    branch: svgIcon('<line x1="6" y1="3" x2="6" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/>'),
    info: svgIcon('<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>'),
    tip: svgIcon('<path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2z"/>'),
    important: svgIcon('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><line x1="12" y1="7" x2="12" y2="11"/><line x1="12" y1="14" x2="12.01" y2="14"/>'),
    warning: svgIcon('<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>'),
    caution: svgIcon('<polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>'),
    database: svgIcon('<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>'),
    exchange: svgIcon('<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>'),
    arrowRight: svgIcon('<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>'),
    arrowLeft: svgIcon('<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>'),
    arrowUp: svgIcon('<polyline points="18 15 12 9 6 15"/>'),
    arrowDown: svgIcon('<polyline points="6 9 12 15 18 9"/>'),
    edit: svgIcon('<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z"/>'),
    copy: svgIcon('<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'),
    send: svgIcon('<line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/>'),
    user: svgIcon('<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>'),
    trash: svgIcon('<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/>'),
    restore: svgIcon('<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>'),
  };
  function escapeHTML(s) {
    return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // Fence sources travel to hydration inside data-* attributes. They're stored
  // base64-encoded because DOMPurify's mXSS guard strips an attribute value that
  // looks like it closes a comment/tag (matches /((--!?|])>)|<\/(style|title)/i)
  // — mermaid source commonly contains `-->` arrows; base64 is always attr-safe.
  function encodeSrc(s) {
    const bytes = new TextEncoder().encode(s);
    let bin = '';
    for (const byte of bytes) bin += String.fromCharCode(byte);
    return btoa(bin);
  }
  function decodeSrc(b64) {
    if (!b64) return '';
    try {
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder().decode(bytes);
    } catch {
      return '';
    }
  }

  function slugify(text) {
    return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }

  function blockHash(s) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h.toString(36).padStart(7, '0').slice(-7);
  }

  /** First non-empty line of a source, trimmed and clamped — a human/agent-
      readable hint for locating a component in the markdown. Angle brackets are
      stripped so the value can't trip DOMPurify's mXSS attribute guard (which
      strips values that look like they close a comment/tag). */
  function blockHint(code) {
    const line = (code.split('\n').find((l) => l.trim()) || '').trim().replace(/[<>]/g, '');
    return line.length > 50 ? line.slice(0, 50) + '…' : line;
  }

  /** The `data-block-*` attributes every component block carries, so its comment
      anchor can reference the exact block by a stable id plus a source hint. */
  function blockAttrs(code) {
    return `data-block-id="${blockHash(code)}" data-block-hint="${escapeHTML(blockHint(code))}"`;
  }

  function applyViewMode(mode) {
    currentViewMode = mode;
    const diffMode = mode === 'side-by-side' ? 'side-by-side' : 'line-by-line';
    document.querySelectorAll('[data-diff]').forEach((block) => {
      block.querySelectorAll('.diff-toolbar button').forEach((b) => b.classList.toggle('active', b.dataset.mode === diffMode));
      if (typeof block._draw === 'function') block._draw(diffMode);
    });
    document.querySelectorAll('.migration-toolbar').forEach((tb) => {
      const block = tb.closest('.migration-block');
      const panes = block && block.querySelector('.mig-updown');
      if (!panes) return;
      tb.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
      panes.classList.toggle('side-by-side', mode === 'side-by-side');
      panes.classList.toggle('unified', mode === 'unified');
    });
  }
  function renderCodeFence(code, lang) {
    const language = (lang || '').trim().toLowerCase();

    if (language === 'mermaid') {
      // Source lives base64-encoded in a data-* attribute (not a <script>) so it
      // survives HTML sanitization intact; hydrateMermaid decodes it.
      return `<div class="mermaid-block" ${blockAttrs(code)} data-mermaid-source="${encodeSrc(code)}"></div>`;
    }

    if (language === 'diff' || language === 'patch') {
      return renderDiffFence(code);
    }

    if (language === 'migration' || language === 'sql-migration' || language === 'db-migration') {
      return renderMigrationFence(code);
    }

    if (language === 'api' || language === 'http') {
      return renderApiFence(code);
    }

    if (language === 'nomnoml') {
      return `<div class="nomnoml-block" ${blockAttrs(code)} data-nomnoml-source="${encodeSrc(code)}"></div>`;
    }

    if (language === 'openapi' || language === 'swagger') {
      return renderOpenApiFence(code);
    }

    if (language === 'filetree' || language === 'file-tree' || language === 'files') {
      return renderFileTreeFence(code);
    }

    if (language === 'question' || language === 'ask') {
      return renderQuestionFence(code);
    }

    if (language === 'tldr' || language === 'tl;dr' || language === 'summary') {
      // Prose summary rendered as a prominent top-of-doc card. The body markdown
      // is rendered at hydrate time (hydrateTldr), not here, to avoid re-entering
      // marked.parse from inside its own renderer.
      return `<div class="tldr-block" ${blockAttrs(code)} data-tldr-source="${encodeSrc(code)}"></div>`;
    }

    if (language === 'decisions' || language === 'attention') {
      // "Needs your decision" card — the top-of-doc list of open decisions the
      // reader must weigh in on. Hydrated like tldr (markdown body rendered at
      // hydrate time to avoid re-entering marked.parse from its own renderer).
      return `<div class="decisions-block" ${blockAttrs(code)} data-decisions-source="${encodeSrc(code)}"></div>`;
    }

    let inner;
    if (window.hljs && language && window.hljs.getLanguage(language)) {
      try {
        inner = window.hljs.highlight(code, { language }).value;
      } catch {
        inner = escapeHTML(code);
      }
    } else if (window.hljs && !language) {
      try {
        inner = window.hljs.highlightAuto(code).value;
      } catch {
        inner = escapeHTML(code);
      }
    } else {
      inner = escapeHTML(code);
    }
    const tag = language ? `<span class="lang-tag">${escapeHTML(language)}</span>` : '';
    return `<div class="codewrap" ${blockAttrs(code)}>${tag}<pre><code class="hljs">${inner}</code></pre></div>`;
  }

  /** Ensure content parses as a unified diff for diff2html. Handles: a full diff
      (pass through), file headers present but NO `@@` hunk (common for authored
      new-file diffs like `--- /dev/null` + all `+` lines — diff2html can't parse
      these and renders "File without changes"), and a bare +/- snippet with no
      headers at all. In the last two cases we synthesize a hunk header with the
      REAL line counts (a fixed "@@ -1,1 +1,1 @@" botches multi-line/side-by-side)
      while preserving any real file headers so the filename still renders. */
  function normalizeDiff(code) {
    const lines = code.split('\n');
    if (lines.length && lines[lines.length - 1] === '') lines.pop();

    // Peel contiguous leading file-header lines so we can tell whether a hunk exists.
    const head = [];
    let i = 0;
    while (i < lines.length && /^(diff --git |index |Index: |--- |\+\+\+ )/.test(lines[i])) {
      head.push(lines[i]);
      i++;
    }
    const body = lines.slice(i);

    // Already has a hunk header → diff2html can parse it; just ensure file headers.
    if (body.some((l) => /^@@/.test(l))) {
      const headers = head.length ? head : ['--- a/snippet', '+++ b/snippet'];
      return `${[...headers, ...body].join('\n')}\n`;
    }

    // No hunk header: synthesize one from the real +/- counts.
    let oldC = 0, newC = 0;
    for (const l of body) {
      if (l[0] === '+') newC++;
      else if (l[0] === '-') oldC++;
      else { oldC++; newC++; } // context (incl. unprefixed lines)
    }
    // Recover the file path from any real +++/--- header for the git-style output.
    const pathFrom = (re) => {
      const h = head.find((l) => re.test(l));
      return h ? h.replace(re, '').replace(/^[ab]\//, '').trim() : '';
    };
    const path = pathFrom(/^\+\+\+ /) || pathFrom(/^--- /) || 'snippet';
    // Emit canonical git headers so diff2html badges + parses correctly: a pure
    // addition is a NEW file (`@@ -0,0 +1,N @@`), a pure deletion a DELETED file,
    // otherwise a normal modification. Bare `--- /dev/null` without these markers
    // mis-renders as "RENAMED" / "File without changes".
    let git, hunk;
    if (oldC === 0 && newC > 0) {
      git = [`diff --git a/${path} b/${path}`, 'new file mode 100644', 'index 0000000..1111111', '--- /dev/null', `+++ b/${path}`];
      hunk = `@@ -0,0 +1,${newC} @@`;
    } else if (newC === 0 && oldC > 0) {
      git = [`diff --git a/${path} b/${path}`, 'deleted file mode 100644', 'index 1111111..0000000', `--- a/${path}`, '+++ /dev/null'];
      hunk = `@@ -1,${oldC} +0,0 @@`;
    } else {
      git = [`diff --git a/${path} b/${path}`, 'index 1111111..2222222 100644', `--- a/${path}`, `+++ b/${path}`];
      hunk = `@@ -1,${oldC} +1,${newC} @@`;
    }
    return `${[...git, hunk, ...body].join('\n')}\n`;
  }

  function renderDiffFence(code) {
    return `<div class="diff-block" ${blockAttrs(code)} data-diff data-diff-source="${encodeSrc(code)}">
      <div class="diff-toolbar">
        <span class="tb-label">diff</span>
        <button type="button" data-mode="line-by-line" class="active">unified</button>
        <button type="button" data-mode="side-by-side">side by side</button>
      </div>
      <div class="diff-body"></div>
    </div>`;
  }

  function renderPlainDiff(code) {
    const lines = code.split('\n').map((l) => {
      const esc = escapeHTML(l) || '&nbsp;';
      if (/^(\+\+\+|---|@@|diff |index )/.test(l)) return `<span class="meta">${esc}</span>`;
      if (l.startsWith('+')) return `<span class="add">${esc}</span>`;
      if (l.startsWith('-')) return `<span class="del">${esc}</span>`;
      return `<span class="ctx">${esc}</span>`;
    });
    return `<pre class="plain-diff">${lines.join('')}</pre>`;
  }

  /** Split a migration fence into up/down sections. Recognizes:
      "-- up" / "-- down", "-- +migrate Up/Down" (sql-migrate),
      "-- migrate:up" / "-- migrate:down" (dbmate). First fence line may be
      a "-- name: ..." or "-- title: ..." comment used as the block title. */
  function parseMigration(code) {
    const upRe = /^\s*--\s*(\+migrate\s+up|migrate:\s*up|up)\b.*$/i;
    const downRe = /^\s*--\s*(\+migrate\s+down|migrate:\s*down|down)\b.*$/i;
    const titleRe = /^\s*--\s*(?:name|title)\s*:\s*(.+)$/i;
    let title = 'Database migration';
    let target = null;
    const sections = { up: [], down: [], other: [] };
    for (const line of code.split('\n')) {
      const t = line.match(titleRe);
      if (t && target === null) { title = t[1].trim(); continue; }
      if (upRe.test(line)) { target = 'up'; continue; }
      if (downRe.test(line)) { target = 'down'; continue; }
      sections[target || 'other'].push(line);
    }
    const clean = (arr) => arr.join('\n').replace(/^\n+|\n+$/g, '');
    return { title, up: clean(sections.up), down: clean(sections.down), other: clean(sections.other) };
  }

  function highlightSQL(code) {
    if (window.hljs) {
      try { return window.hljs.highlight(code, { language: 'sql' }).value; } catch { /* fall through */ }
    }
    return escapeHTML(code);
  }

  function renderMigrationFence(code) {
    const m = parseMigration(code);
    const pane = (cls, label, sql) =>
      `<div class="migration-pane ${cls}">
        <div class="pane-label">${label}</div>
        <pre><code class="hljs">${highlightSQL(sql)}</code></pre>
      </div>`;
    const bothPanes = m.up && m.down;
    let panes = '';
    let toolbar = '';
    if (m.up || m.down) {
      // Two panes side-by-side only when BOTH exist; a lone up/down pane renders
      // single-column (`unified`) so an irreversible migration has no empty half.
      panes = `<div class="migration-panes mig-updown ${bothPanes ? 'side-by-side' : 'unified'}">
        ${m.up ? pane('up', `${ICON.arrowUp} up — apply`, m.up) : ''}
        ${m.down ? pane('down', `${ICON.arrowDown} down — roll back`, m.down) : ''}
      </div>`;
      if (m.other) {
        panes = `<div class="migration-panes">${pane('up', 'preamble', m.other)}</div>` + panes;
      }
      if (bothPanes) {
        // Same unified / side-by-side toggle idiom as the diff viewer.
        toolbar = `<div class="migration-toolbar">
          <span class="tb-label mono">up / down</span>
          <button type="button" data-mode="side-by-side" class="active">side by side</button>
          <button type="button" data-mode="unified">unified</button>
        </div>`;
      }
    } else {
      panes = `<div class="migration-panes">${pane('up', 'migration', m.other)}</div>`;
    }
    const reversible = bothPanes ? 'reversible' : 'irreversible';
    return `<div class="migration-block" ${blockAttrs(code)}>
      <div class="migration-head">
        <span class="mig-icon">${ICON.database}</span>
        <span class="mig-title">${escapeHTML(m.title)}</span>
        <span class="mig-badge">${reversible}</span>
      </div>
      ${toolbar}
      ${panes}
    </div>`;
  }

  /** Wire the migration up/down side-by-side ⇄ unified toggle. Shares the same
      global view-mode preference as the diff toolbar (see applyViewMode). */
  function hydrateMigrations(container) {
    container.querySelectorAll('.migration-toolbar').forEach((tb) => {
      const block = tb.closest('.migration-block');
      const panes = block && block.querySelector('.mig-updown');
      if (!panes) return;
      tb.querySelectorAll('button').forEach((btn) => {
        btn.addEventListener('click', () => applyViewMode(btn.dataset.mode === 'unified' ? 'unified' : 'side-by-side'));
      });
      // No global preference yet → this component's historical default (side-by-side).
      const mode = currentViewMode === 'unified' ? 'unified' : 'side-by-side';
      tb.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
      panes.classList.toggle('side-by-side', mode === 'side-by-side');
      panes.classList.toggle('unified', mode === 'unified');
    });
  }

  /* ---------- API request/response fences ---------- */

  const METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'TRACE'];

  function tryPrettyJSON(text) {
    const t = text.trim();
    if (!t || !(t.startsWith('{') || t.startsWith('['))) return null;
    try { return JSON.stringify(JSON.parse(t), null, 2); } catch { return null; }
  }

  function highlightBody(text) {
    const pretty = tryPrettyJSON(text);
    const body = pretty ?? text.trim();
    if (window.hljs) {
      try {
        return window.hljs.highlight(body, { language: pretty ? 'json' : 'plaintext' }).value;
      } catch { /* fall through */ }
    }
    return escapeHTML(body);
  }

  /** Parse an ```api fence: an HTTP exchange in plain or `curl -v` style
      (`>` request lines, `<` response lines). Returns {request, response},
      each {startLine, headers[], body}. */
  function parseApiExchange(code) {
    const lines = code.split('\n');
    const req = { startLine: '', headers: [], body: [] };
    const res = { startLine: '', headers: [], body: [] };
    let target = req;
    let inBody = false;
    for (let raw of lines) {
      let line = raw;
      const curl = line.match(/^([<>])\s?(.*)$/);
      if (curl) {
        const dir = curl[1];
        line = curl[2];
        const next = dir === '>' ? req : res;
        if (next !== target) { target = next; inBody = false; }
      }
      if (/^HTTP\/[\d.]+\s+\d{3}/.test(line.trim())) {
        target = res;
        inBody = false;
        res.startLine = line.trim();
        continue;
      }
      const methodLine = line.match(new RegExp(`^(${METHODS.join('|')})\\s+(\\S+)(\\s+HTTP/[\\d.]+)?$`));
      if (methodLine && !inBody && target === req && !req.startLine) {
        req.startLine = line.trim();
        continue;
      }
      if (!inBody) {
        if (line.trim() === '') {
          if (target.startLine || target.headers.length) inBody = true;
          continue;
        }
        if (/^[A-Za-z][A-Za-z0-9-]*:\s?/.test(line)) {
          target.headers.push(line.trim());
          continue;
        }
        inBody = true;
      }
      target.body.push(line);
    }
    const finish = (x) => ({
      startLine: x.startLine,
      headers: x.headers,
      body: x.body.join('\n').replace(/^\n+|\n+$/g, ''),
    });
    return { request: finish(req), response: finish(res) };
  }

  function methodBadge(method) {
    return `<span class="api-method m-${method.toLowerCase()}">${escapeHTML(method)}</span>`;
  }

  function statusBadge(status) {
    const cls = status >= 500 ? 's-5xx' : status >= 400 ? 's-4xx' : status >= 300 ? 's-3xx' : 's-2xx';
    return `<span class="api-status ${cls}">${status}</span>`;
  }

  function renderApiHalf(kind, part) {
    if (!part.startLine && !part.headers.length && !part.body) return '';
    let head = '';
    if (kind === 'request') {
      const m = part.startLine.match(/^(\S+)\s+(\S+)/);
      head = m
        ? `${methodBadge(m[1])}<code class="api-path">${escapeHTML(m[2])}</code>`
        : `<code class="api-path">${escapeHTML(part.startLine)}</code>`;
    } else {
      const m = part.startLine.match(/^HTTP\/[\d.]+\s+(\d{3})\s*(.*)$/);
      head = m
        ? `${statusBadge(Number(m[1]))}<span class="api-status-text">${escapeHTML(m[2] || '')}</span>`
        : `<span class="api-status-text">${escapeHTML(part.startLine || 'response')}</span>`;
    }
    const headers = part.headers.length
      ? `<details class="api-headers"><summary class="mono">${part.headers.length} header${part.headers.length > 1 ? 's' : ''}</summary><pre><code class="hljs">${escapeHTML(part.headers.join('\n'))}</code></pre></details>`
      : '';
    const body = part.body
      ? `<pre class="api-body"><code class="hljs">${highlightBody(part.body)}</code></pre>`
      : '';
    return `<div class="api-half api-${kind}">
      <div class="api-half-label mono">${kind === 'request' ? `${ICON.arrowRight} request` : `${ICON.arrowLeft} response`}</div>
      <div class="api-startline">${head}</div>
      ${headers}${body}
    </div>`;
  }

  function renderApiFence(code) {
    const { request, response } = parseApiExchange(code);
    if (!request.startLine && !response.startLine) {
      return `<div class="codewrap" ${blockAttrs(code)}><span class="lang-tag">api</span><pre><code class="hljs">${escapeHTML(code)}</code></pre></div>`;
    }
    return `<div class="api-block" ${blockAttrs(code)}>${renderApiHalf('request', request)}${renderApiHalf('response', response)}</div>`;
  }

  /* ---------- OpenAPI fences ---------- */

  /** Returns `{ spec }` or `{ error }` — the reason is shown in the fallback
      block, so an author sees why the explorer did not render. */
  function parseOpenApiSpec(code) {
    const t = code.trim();
    if (t.startsWith('{')) {
      try { return { spec: JSON.parse(t) }; } catch (err) { return { error: `invalid JSON — ${err.message}` }; }
    }
    if (!window.jsyaml) return { error: 'YAML parser not loaded' };
    try {
      return { spec: window.jsyaml.load(t) };
    } catch (err) {
      const line = err.mark && Number.isInteger(err.mark.line) ? ` (line ${err.mark.line + 1} of the fence)` : '';
      return { error: `invalid YAML — ${err.reason || err.message}${line}` };
    }
  }

  function schemaToText(schema, depth = 0) {
    if (!schema || typeof schema !== 'object' || depth > 6) return String(schema ?? '');
    if (schema.$ref) return schema.$ref.split('/').pop();
    if (schema.type === 'array') return `${schemaToText(schema.items, depth + 1)}[]`;
    if (schema.type === 'object' || schema.properties) {
      const props = Object.entries(schema.properties || {})
        .map(([k, v]) => {
          const req = (schema.required || []).includes(k) ? '*' : '';
          return `${'  '.repeat(depth + 1)}${k}${req}: ${schemaToText(v, depth + 1)}`;
        })
        .join('\n');
      return props ? `{\n${props}\n${'  '.repeat(depth)}}` : 'object';
    }
    let s = schema.type || 'any';
    if (schema.format) s += ` (${schema.format})`;
    if (schema.enum) s += ` ∈ [${schema.enum.join(', ')}]`;
    return s;
  }

  function renderOpenApiOperation(path, method, op) {
    const params = (op.parameters || [])
      .map((p) => {
        const schema = p.schema ? schemaToText(p.schema) : p.type || '';
        return `<tr><td class="mono">${escapeHTML(p.name)}${p.required ? '<span class="oa-req">*</span>' : ''}</td><td class="mono">${escapeHTML(p.in || '')}</td><td class="mono">${escapeHTML(schema)}</td><td>${escapeHTML(p.description || '')}</td></tr>`;
      })
      .join('');
    const paramsTable = params
      ? `<div class="oa-sub mono">parameters</div><table class="oa-table"><thead><tr><th>name</th><th>in</th><th>type</th><th>description</th></tr></thead><tbody>${params}</tbody></table>`
      : '';

    let bodyBlock = '';
    const content = op.requestBody?.content;
    if (content) {
      const [ctype, media] = Object.entries(content)[0] || [];
      if (media?.schema) {
        bodyBlock = `<div class="oa-sub mono">request body · ${escapeHTML(ctype)}</div><pre class="oa-schema"><code>${escapeHTML(schemaToText(media.schema))}</code></pre>`;
      }
    }

    const responses = Object.entries(op.responses || {})
      .map(([codeStr, r]) => {
        const status = Number(codeStr) || 0;
        const badge = status ? statusBadge(status) : `<span class="api-status s-3xx">${escapeHTML(codeStr)}</span>`;
        const rcontent = r?.content && Object.entries(r.content)[0];
        const rschema = rcontent?.[1]?.schema
          ? `<pre class="oa-schema"><code>${escapeHTML(schemaToText(rcontent[1].schema))}</code></pre>`
          : '';
        return `<div class="oa-response">${badge}<span>${escapeHTML(r?.description || '')}</span>${rschema}</div>`;
      })
      .join('');
    const responsesBlock = responses ? `<div class="oa-sub mono">responses</div>${responses}` : '';

    return `<details class="oa-op">
      <summary>${methodBadge(method.toUpperCase())}<code class="api-path">${escapeHTML(path)}</code><span class="oa-summary">${escapeHTML(op.summary || '')}</span></summary>
      <div class="oa-op-body">
        ${op.description ? `<p>${escapeHTML(op.description)}</p>` : ''}
        ${paramsTable}${bodyBlock}${responsesBlock}
      </div>
    </details>`;
  }

  function renderOpenApiFence(code) {
    const { spec, error } = parseOpenApiSpec(code);
    const problem = error
      || (!spec || typeof spec !== 'object' ? 'the document is not a mapping'
        : !spec.paths || typeof spec.paths !== 'object' ? 'no `paths:` object' : null);
    if (problem) {
      return `<div class="codewrap" ${blockAttrs(code)}><span class="lang-tag">openapi</span><div class="render-error">openapi: not rendered — ${escapeHTML(problem)}. Quote any value that contains , [ ] { } : or #, then reload.\n\n${escapeHTML(code)}</div></div>`;
    }
    const title = spec.info?.title || 'API';
    const version = spec.info?.version ? ` · v${spec.info.version}` : '';
    const ops = [];
    for (const [path, methods] of Object.entries(spec.paths)) {
      if (!methods || typeof methods !== 'object') continue;
      for (const [method, op] of Object.entries(methods)) {
        if (!METHODS.includes(method.toUpperCase()) || !op || typeof op !== 'object') continue;
        ops.push(renderOpenApiOperation(path, method, op));
      }
    }
    return `<div class="openapi-block" ${blockAttrs(code)}>
      <div class="oa-head">
        <span class="mig-icon">${ICON.exchange}</span>
        <span class="mig-title">${escapeHTML(title)}${escapeHTML(version)}</span>
        <span class="mig-badge">openapi · read-only</span>
      </div>
      ${ops.join('')}
    </div>`;
  }

  /* ---------- file-tree fence ---------- */

  const FILE_FLAGS = {
    a: 'added', m: 'modified', d: 'deleted', r: 'renamed',
    added: 'added', modified: 'modified', changed: 'modified',
    deleted: 'deleted', removed: 'deleted', renamed: 'renamed', moved: 'renamed',
  };

  // Inline-only markdown (bold/italic/code/links) for file descriptions; the
  // result is sanitized by the outer sanitizeHTML pass like all fence output.
  function inlineMarkdown(s) {
    try {
      return window.marked ? window.marked.parseInline(s) : escapeHTML(s);
    } catch {
      return escapeHTML(s);
    }
  }

  /** Render a ` ```filetree ` fence: a "what changed" file map as a striped
      table. Each line is `<flag> <path>  <note>` (flag = A|M|D|R or
      added/modified/deleted/renamed; note optional, separated by 2+ spaces, a
      tab, or " — ", and may use inline markdown). A line starting with `#` is a
      group heading. Shared directories collapse into folder rows so filenames
      shrink to basenames. */
  function renderFileTreeFence(code) {
    // Parse into groups of {flag, path, note} entries.
    const groups = [];
    let cur = { label: null, entries: [] };
    groups.push(cur);
    for (const raw of code.split('\n')) {
      const line = raw.replace(/\s+$/, '');
      if (!line.trim()) continue;
      if (line.trim().startsWith('#')) {
        cur = { label: line.replace(/^\s*#\s?/, ''), entries: [] };
        groups.push(cur);
        continue;
      }
      let flag = '';
      let rest = line.trim();
      const fm = rest.match(/^([A-Za-z]+)\s+(\S.*)$/);
      if (fm && FILE_FLAGS[fm[1].toLowerCase()]) { flag = FILE_FLAGS[fm[1].toLowerCase()]; rest = fm[2]; }
      let path = rest.trim();
      let note = '';
      // A rename ("old -> new") legitimately has spaces inside the path itself,
      // so its "path contains whitespace" isn't a sign of a bad split.
      const isRenameShape = /\s(?:->|→)\s/.test(rest);
      // A deliberate 2+-space/tab separator is unambiguous — trust it even when
      // the path itself contains single spaces ("My Documents/report v2.txt").
      const explicit = rest.match(/^(.*?)(?:\s{2,}|\t)(.+)$/);
      // " — " is also a real separator, EXCEPT when it appears to sit *inside
      // the note* of a single-space-separated entry: the captured "path" has
      // internal spaces AND the line starts with a path-looking token
      // (contains '.' or '/'), e.g. "A src/x/route.ts PUT stuff — proxies Y".
      const dash = explicit ? null : rest.match(/^(.*?)\s+—\s+(.+)$/);
      if (explicit) {
        path = explicit[1].trim();
        note = explicit[2].trim();
      } else if (dash && (isRenameShape || !/\s/.test(dash[1].trim()) || !/^\S*[./]/.test(rest))) {
        path = dash[1].trim();
        note = dash[2].trim();
      } else {
        // No separator (bare entry / single-space note), or a rejected " — ".
        // A single space typed instead of the real separator is easy to do by
        // accident — re-split so the note doesn't fold into the path chip: the
        // path is the first whitespace-delimited token when it looks like a
        // path (contains '.' or '/'), and everything after it is the note.
        const renameNote = rest.match(/^(\S+\s*(?:->|→)\s*\S+)\s+(\S.*)$/);
        if (renameNote) {
          path = renameNote[1].trim();
          note = renameNote[2].trim();
        } else if (!isRenameShape) {
          const one = rest.match(/^(\S+)\s+(\S.*)$/);
          if (one && /[./]/.test(one[1])) { path = one[1]; note = one[2].trim(); }
        }
      }
      cur.entries.push({ flag, path, note });
    }
    const used = groups.filter((g) => g.entries.length);

    // Build a directory trie for one group's entries.
    const buildTree = (entries) => {
      const root = { dirs: new Map(), files: [] };
      for (const e of entries) {
        // For renames ("old -> new"), place by the new path. Collapse the shared
        // directory the way plain rows do: show "old.go → new.go" when both sit
        // in the same folder, else "old/path → newbase".
        const arrow = e.path.split(/\s*(?:->|→)\s*/);
        const treePath = arrow.length === 2 ? arrow[1] : e.path;
        const segs = treePath.split('/').filter(Boolean);
        const base = segs.pop();
        let name;
        if (arrow.length === 2) {
          const [oldP, newP] = arrow.map((s) => s.trim());
          const oldBase = oldP.split('/').pop();
          const sameDir = oldP.split('/').slice(0, -1).join('/') === newP.split('/').slice(0, -1).join('/');
          name = sameDir ? `${oldBase} → ${base}` : `${oldP} → ${base}`;
        } else {
          name = base || treePath;
        }
        let node = root;
        for (const seg of segs) {
          if (!node.dirs.has(seg)) node.dirs.set(seg, { dirs: new Map(), files: [] });
          node = node.dirs.get(seg);
        }
        node.files.push({ ...e, name });
      }
      return root;
    };

    const flagBadge = (f) => f
      ? `<span class="ft-flag ft-${f}" title="${f}">${f[0].toUpperCase()}</span>`
      : '<span class="ft-flag ft-none"></span>';

    const fileRow = (f, depth) => {
      const pad = 12 + depth * 18;
      return `<tr class="ft-row">
        <td class="ft-name" style="padding-left:${pad}px"><span class="ft-inner">${flagBadge(f.flag)}<code class="ft-path">${escapeHTML(f.name)}</code></span></td>
        <td class="ft-note">${f.note ? inlineMarkdown(f.note) : ''}</td>
      </tr>`;
    };
    const dirRow = (label, depth) => {
      const pad = 12 + depth * 18;
      return `<tr class="ft-dirrow"><td class="ft-dir" colspan="2" style="padding-left:${pad}px"><span class="ft-inner">${ICON.folder}<span>${escapeHTML(label)}/</span></span></td></tr>`;
    };

    // Render a trie node; collapse single-child directory chains (a/b/c).
    const renderNode = (node, depth) => {
      let out = '';
      for (const [seg, child] of node.dirs) {
        let label = seg;
        let c = child;
        while (c.files.length === 0 && c.dirs.size === 1) {
          const [s2, c2] = c.dirs.entries().next().value;
          label += '/' + s2;
          c = c2;
        }
        out += dirRow(label, depth);
        out += renderNode(c, depth + 1);
      }
      for (const f of node.files) out += fileRow(f, depth);
      return out;
    };

    const rows = used.map((g) => {
      const header = g.label
        ? `<tr class="ft-grouprow"><td class="ft-group" colspan="2">${escapeHTML(g.label)}</td></tr>`
        : '';
      return header + renderNode(buildTree(g.entries), 0);
    }).join('');

    return `<div class="filetree-block" ${blockAttrs(code)}>
      <div class="ft-scroll"><table class="ft-table"><tbody>${rows}</tbody></table></div>
    </div>`;
  }

  /* ---------- agent questions ---------- */

  /** Parse a ` ```question ` fence. First line is the prompt; `- `/`* ` lines are
      options; a lone leading `multiple`/`multi` line makes it multi-select; any
      other non-option lines after the prompt form an optional description. */
  function parseQuestion(code) {
    const lines = code.split('\n').map((l) => l.replace(/\s+$/, '')).filter((l) => l.trim());
    let multiple = false;
    if (lines.length && /^(multiple|multi|select all( that apply)?)$/i.test(lines[0].trim())) {
      multiple = true;
      lines.shift();
    }
    const question = (lines.shift() || '').trim();
    const options = [];
    const descParts = [];
    for (const l of lines) {
      const m = l.match(/^\s*[-*]\s+(.*)$/);
      if (m && m[1].trim()) options.push(m[1].trim());
      else descParts.push(l.trim());
    }
    return { question, options, multiple, description: descParts.join(' ').trim() };
  }

  function renderQuestionFence(code) {
    const { question, options, multiple, description } = parseQuestion(code);
    if (!question) {
      return `<div class="codewrap" ${blockAttrs(code)}><span class="lang-tag">question</span><pre><code class="hljs">${escapeHTML(code)}</code></pre></div>`;
    }
    const type = multiple ? 'checkbox' : 'radio';
    // value stays the plain option text (that's the answer we store); the visible
    // label may use inline markdown for emphasis.
    const opts = options.map((o) => `
      <label class="q-option">
        <input type="${type}" name="q-opt" value="${escapeHTML(o)}" />
        <span>${inlineMarkdown(o)}</span>
      </label>`).join('');
    return `<div class="question-block" ${blockAttrs(code)}>
      <div class="q-head">
        <span class="mig-icon">${ICON.help}</span>
        <span class="q-title">${inlineMarkdown(question)}</span>
        ${multiple ? '<span class="q-badge">select any</span>' : ''}
      </div>
      ${description ? `<div class="q-desc">${inlineMarkdown(description)}</div>` : ''}
      <form class="q-form">
        ${opts ? `<div class="q-options">${opts}</div>` : ''}
        <label class="q-other">
          <span class="q-other-label mono">${opts ? 'or write your own' : 'your answer'}</span>
          <input type="text" class="q-other-input" placeholder="Type a custom answer…" />
        </label>
        <div class="q-actions"><button type="submit" class="q-send">Send answer</button></div>
      </form>
      <div class="q-answered" hidden></div>
    </div>`;
  }

  /* ---------- markdown → sanitized HTML ---------- */

  function renderMarkdown(md) {
    if (!window.marked) {
      return `<pre>${escapeHTML(md)}</pre>`;
    }
    const renderer = new window.marked.Renderer();
    renderer.code = (code, infostring) => {
      // Vendored marked is v12.0.2, which calls renderer.code(code, infostring).
      // For a Renderer instance passed as options.renderer (this wiring), v13+
      // already calls renderer.code(token) — a single token object — unconditionally
      // (useNewRenderer only affects renderers registered via marked.use()). Handle
      // both forms so a future vendor bump doesn't break rendering.
      if (typeof code === 'object' && code !== null) {
        return renderCodeFence(code.text || '', code.lang || '');
      }
      return renderCodeFence(code, infostring || '');
    };
    return window.marked.parse(md, { renderer, gfm: true, breaks: false });
  }

  /** Sanitize rendered markdown before it touches innerHTML. A served document
      is untrusted (e.g. a recap of someone else's branch), so raw <script>,
      event handlers, and javascript: links must be stripped. DOMPurify keeps
      our data-* fence carriers and dangerous-scheme links are dropped. */
  function sanitizeHTML(dirty) {
    if (window.DOMPurify) {
      return window.DOMPurify.sanitize(dirty, { FORBID_TAGS: ['iframe', 'object', 'embed', 'link', 'base', 'meta'] });
    }
    // DOMPurify is vendored and same-origin, so this is effectively unreachable;
    // if it ever fails to load, show escaped source rather than execute markup.
    return `<pre>${escapeHTML(dirty)}</pre>`;
  }

  // SVG-preserving sanitize for the diagram renderers (mermaid/nomnoml). The
  // libraries escape their own output (and mermaid runs securityLevel:'strict'),
  // but their result is injected via innerHTML, so this is a second line of
  // defense that keeps SVG/foreignObject/style intact.
  function sanitizeSvg(dirty) {
    if (window.DOMPurify) {
      return window.DOMPurify.sanitize(dirty, {
        USE_PROFILES: { svg: true, svgFilters: true, html: true },
        ADD_TAGS: ['foreignObject', 'style'],
      });
    }
    return `<pre>${escapeHTML(dirty)}</pre>`;
  }

  /* ---------- imperative hydration (runs on a rendered container) ---------- */

  function initMermaid(theme) {
    if (window.mermaid) {
      window.mermaid.initialize({
        startOnLoad: false,
        theme: theme === 'dark' ? 'dark' : 'neutral',
        securityLevel: 'strict',
        htmlLabels: false,
        flowchart: { htmlLabels: false },
      });
    }
  }

  function cloneDiagram(svg) {
    const clone = svg.cloneNode(true);
    clone.removeAttribute('width');
    clone.removeAttribute('height');
    clone.style.maxWidth = 'none';
    // SVG marker references resolve against the entire document.
    const suffix = `-dm${Math.random().toString(36).slice(2, 7)}`;
    clone.querySelectorAll('[id]').forEach((el) => {
      const oldId = el.id;
      const newId = oldId + suffix;
      el.id = newId;
      clone.querySelectorAll('*').forEach((ref) => {
        for (const attr of ref.attributes) {
          if (attr.value.includes(`#${oldId}`)) ref.setAttribute(attr.name, attr.value.split(`#${oldId}`).join(`#${newId}`));
        }
      });
    });
    clone.style.cursor = 'inherit';
    return clone;
  }

  const expandedDiagrams = new WeakMap();
  function openDiagramModal(block, svg) {
    const overlay = document.createElement('div');
    overlay.className = 'diagram-modal';
    overlay.innerHTML = `<div class="dm-backdrop"></div><div class="dm-panel">
      <button type="button" class="dm-close" title="Close (Esc)">${ICON.close}</button>
      <div class="dm-stage"></div>
      <div class="dm-toolbar">
        <button type="button" class="dm-out" title="Zoom out (−)">${ICON.minus}</button>
        <span class="dm-level">100%</span>
        <button type="button" class="dm-in" title="Zoom in (+)">${ICON.plus}</button>
        <button type="button" class="dm-fit" title="Fit width (0)">fit</button>
      </div></div>`;
    const stage = overlay.querySelector('.dm-stage');
    let clone = cloneDiagram(svg);
    stage.appendChild(clone);
    document.body.appendChild(overlay); // in DOM so stage.clientWidth is measurable

    // Zoom by setting the SVG's real layout width (height auto-follows the
    // viewBox), so the stage's scroll area grows and you can pan — a CSS
    // transform would enlarge visually but not create scrollbars. Default "fit"
    // fills the stage width (like the doc, but the full modal width), so a TALL
    // diagram stays large and scrolls vertically instead of shrinking to height.
    const level = overlay.querySelector('.dm-level');
    let baseW = 1, zoom = 1;
    const apply = () => {
      clone.style.width = `${Math.round(baseW * zoom)}px`;
      clone.style.height = 'auto';
      level.textContent = `${Math.round(zoom * 100)}%`;
    };
    const fit = () => { baseW = Math.max(200, stage.clientWidth - 56); zoom = 1; apply(); };
    const setZoom = (z) => { zoom = Math.min(6, Math.max(0.2, z)); apply(); };
    fit();
    expandedDiagrams.set(block, (next) => {
      clone = cloneDiagram(next);
      apply();
      stage.replaceChildren(clone);
    });
    overlay.querySelector('.dm-in').addEventListener('click', () => setZoom(zoom * 1.25));
    overlay.querySelector('.dm-out').addEventListener('click', () => setZoom(zoom * 0.8));
    overlay.querySelector('.dm-fit').addEventListener('click', fit);
    stage.addEventListener('wheel', (e) => {
      if (!e.ctrlKey && !e.metaKey) return; // plain wheel scrolls/pans; ctrl/⌘+wheel zooms
      e.preventDefault();
      setZoom(zoom * (e.deltaY < 0 ? 1.1 : 0.9));
    }, { passive: false });

    // Drag-to-pan: hold and drag anywhere on the stage to scroll around a
    // zoomed-in diagram (scrollbars and ⌘/ctrl+wheel still work too).
    let panning = false, sx = 0, sy = 0, sl = 0, st = 0;
    const onDown = (e) => {
      if (e.button !== 0 || e.target.closest('.dm-toolbar, .dm-close')) return;
      panning = true; sx = e.clientX; sy = e.clientY; sl = stage.scrollLeft; st = stage.scrollTop;
      stage.classList.add('grabbing');
      e.preventDefault();
    };
    const onMove = (e) => {
      if (!panning) return;
      stage.scrollLeft = sl - (e.clientX - sx);
      stage.scrollTop = st - (e.clientY - sy);
    };
    const onUp = () => { panning = false; stage.classList.remove('grabbing'); };
    stage.addEventListener('mousedown', onDown);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);

    const close = () => {
      expandedDiagrams.delete(block);
      overlay.remove();
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') close();
      else if (e.key === '+' || e.key === '=') setZoom(zoom * 1.25);
      else if (e.key === '-' || e.key === '_') setZoom(zoom * 0.8);
      else if (e.key === '0') fit();
    };
    overlay.querySelector('.dm-close').addEventListener('click', close);
    overlay.querySelector('.dm-backdrop').addEventListener('click', close);
    document.addEventListener('keydown', onKey);
  }

  /** A very wide/short diagram (e.g. a long left-to-right flowchart chain)
      scaled down by `max-width:100%` to fit the card can become illegible —
      shrinking a ~300px-tall diagram to fit a 700px-wide card can leave text a
      few px tall. If fitting the diagram to the card would shrink it past a
      legibility floor, keep it at natural size instead and let the card's own
      overflow-x:auto (already set) scroll horizontally. Diagrams that already
      fit (scale >= 1) are left untouched — no gratuitous scrollbars. */
  function fitDiagramSvg(block, svg) {
    // Not laid out (display:none ancestor / detached): clientWidth reads 0 and
    // the scale math below would pin every diagram wide. Skip — the default
    // max-width:100% behavior is the safe fallback.
    if (!block.clientWidth) return;
    const vb = svg.viewBox && svg.viewBox.baseVal;
    const rect = svg.getBoundingClientRect();
    const natW = (vb && vb.width) || rect.width;
    const natH = (vb && vb.height) || rect.height;
    if (!natW || !natH) return;
    const cs = getComputedStyle(block);
    const padX = parseFloat(cs.paddingLeft || '0') + parseFloat(cs.paddingRight || '0');
    const innerW = Math.max(1, block.clientWidth - padX);
    const scale = innerW / natW;
    // Legibility floor: below ~220px rendered height, or a scale factor below
    // 0.7x, text reads as illegible — chosen from observing a ~290px-tall
    // diagram shrink to ~110px (0.38x) on a 10-node `flowchart LR` chain.
    if (scale < 1 && (natH * scale < 220 || scale < 0.7)) {
      svg.style.maxWidth = 'none';
      svg.style.width = `${natW}px`;
      block.classList.add('diagram-wide');
    }
  }

  /** Give a rendered diagram card a hover "expand" button and click-to-open. */
  function addDiagramExpand(block) {
    const svg = block.querySelector('svg');
    if (!svg || block.querySelector('.diagram-expand')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'diagram-expand';
    btn.title = 'Open full screen';
    btn.innerHTML = ICON.expand;
    btn.addEventListener('click', (e) => { e.stopPropagation(); openDiagramModal(block, svg); });
    block.appendChild(btn);
    svg.style.cursor = 'zoom-in';
    svg.addEventListener('click', () => openDiagramModal(block, svg));
  }

  async function hydrateMermaid(container, isCanceled = () => false) {
    const blocks = container.querySelectorAll('.mermaid-block');
    if (!blocks.length) return;
    if (!window.mermaid) {
      for (const b of blocks) {
        b.innerHTML = `<pre style="text-align:left">${escapeHTML(decodeSrc(b.dataset.mermaidSource))}</pre>`;
      }
      return;
    }
    for (const b of blocks) {
      // Bail if the document/theme moved on mid-loop, so a stale run doesn't keep
      // rendering under an outdated theme.
      if (isCanceled()) return;
      const src = decodeSrc(b.dataset.mermaidSource);
      const id = `m-${Math.random().toString(36).slice(2, 9)}`;
      try {
        const { svg } = await window.mermaid.render(id, src);
        if (isCanceled()) return;
        b.innerHTML = sanitizeSvg(svg);
        const svgEl = b.querySelector('svg');
        if (svgEl) {
          fitDiagramSvg(b, svgEl);
          expandedDiagrams.get(b)?.(svgEl);
        }
        addDiagramExpand(b);
      } catch (err) {
        document.getElementById(`d${id}`)?.remove(); // mermaid leaves an error node behind
        b.innerHTML = `<div class="render-error">mermaid: ${escapeHTML(String(err.message || err))}\n\n${escapeHTML(src)}</div>`;
      }
    }
  }

  function hydrateNomnoml(container) {
    for (const b of container.querySelectorAll('.nomnoml-block')) {
      const src = decodeSrc(b.dataset.nomnomlSource);
      if (!window.nomnoml) {
        b.innerHTML = `<pre style="text-align:left">${escapeHTML(src)}</pre>`;
        continue;
      }
      try {
        b.innerHTML = sanitizeSvg(window.nomnoml.renderSvg(src));
        const svg = b.querySelector('svg');
        if (svg) {
          svg.removeAttribute('width'); svg.removeAttribute('height'); svg.style.maxWidth = '100%';
          fitDiagramSvg(b, svg);
        }
        addDiagramExpand(b);
      } catch (err) {
        b.innerHTML = `<div class="render-error">nomnoml: ${escapeHTML(String(err.message || err))}\n\n${escapeHTML(src)}</div>`;
      }
    }
  }

  // diff2html logs a benign "Failed to parse lines, starting in 0!" to
  // console.error for new-file (`@@ -0,0`) hunks even though it renders them
  // correctly. Swallow only that message so it doesn't masquerade as a real page
  // error during review; everything else passes through untouched.
  function quietDiff2Html(fn) {
    const orig = console.error;
    console.error = (...a) => {
      if (typeof a[0] === 'string' && a[0].includes('Failed to parse lines')) return;
      orig.apply(console, a);
    };
    try { return fn(); } finally { console.error = orig; }
  }

  function hydrateDiffs(container) {
    for (const block of container.querySelectorAll('[data-diff]')) {
      const src = decodeSrc(block.dataset.diffSource);
      const body = block.querySelector('.diff-body');
      const draw = (mode) => {
        if (window.Diff2Html) {
          try {
            body.innerHTML = sanitizeHTML(quietDiff2Html(() => window.Diff2Html.html(normalizeDiff(src), {
              drawFileList: false,
              matching: 'lines',
              outputFormat: mode,
              colorScheme: 'auto',
            })));
            return;
          } catch { /* fall through */ }
        }
        body.innerHTML = renderPlainDiff(src);
      };
      // Stashed on the element so the global applyViewMode() can redraw this
      // specific block from outside this loop's closure.
      block._draw = draw;
      const buttons = block.querySelectorAll('.diff-toolbar button');
      buttons.forEach((btn) => {
        btn.addEventListener('click', () => applyViewMode(btn.dataset.mode === 'side-by-side' ? 'side-by-side' : 'unified'));
      });
      // No global preference yet → this component's historical default (unified).
      const diffMode = currentViewMode === 'side-by-side' ? 'side-by-side' : 'line-by-line';
      buttons.forEach((b) => b.classList.toggle('active', b.dataset.mode === diffMode));
      draw(diffMode);
    }
  }

  const ADMONITIONS = {
    NOTE: { cls: 'note', label: 'Note', icon: 'info' },
    TIP: { cls: 'tip', label: 'Tip', icon: 'tip' },
    IMPORTANT: { cls: 'important', label: 'Important', icon: 'important' },
    WARNING: { cls: 'warning', label: 'Warning', icon: 'warning' },
    CAUTION: { cls: 'caution', label: 'Caution', icon: 'caution' },
  };

  /** Convert GitHub-style alert blockquotes (`> [!NOTE]` …) into styled callout
      boxes. Runs on the sanitized DOM; a blockquote without a recognized marker
      is left untouched. */
  function hydrateAdmonitions(container) {
    container.querySelectorAll('blockquote').forEach((bq) => {
      const first = bq.firstElementChild;
      if (!first) return;
      // The marker sits in the first text node, e.g. "[!NOTE]" then a <br>.
      let node = first.firstChild;
      while (node && node.nodeType === 3 && !node.nodeValue.trim()) node = node.nextSibling;
      if (!node || node.nodeType !== 3) return;
      const m = node.nodeValue.match(/^\s*\[!(\w+)\]\s*/);
      if (!m) return;
      const def = ADMONITIONS[m[1].toUpperCase()];
      if (!def) return;
      // Strip the marker; drop the node (and a trailing <br>) if nothing remains.
      node.nodeValue = node.nodeValue.slice(m[0].length);
      if (!node.nodeValue.trim()) {
        const next = node.nextSibling;
        node.remove();
        if (next && next.tagName === 'BR') next.remove();
      }
      // Icon-chip callout (Notion's own pattern): [ icon | title + body ].
      const box = document.createElement('div');
      box.className = `admonition adm-${def.cls}`;
      const chip = document.createElement('span');
      chip.className = 'adm-ichip';
      chip.innerHTML = ICON[def.icon];
      const main = document.createElement('div');
      const title = document.createElement('div');
      title.className = 'adm-title';
      title.textContent = def.label;
      const body = document.createElement('div');
      body.className = 'adm-body';
      while (bq.firstChild) body.appendChild(bq.firstChild);
      main.appendChild(title);
      main.appendChild(body);
      box.appendChild(chip);
      box.appendChild(main);
      bq.replaceWith(box);
    });
  }

  /** Render a ```tldr fence's markdown body into a prominent summary card.
      Runs after the empty block is in the DOM (like hydrateMermaid); the body is
      rendered here rather than during the main parse to avoid re-entering
      marked.parse from inside renderCodeFence. */
  function hydrateTldr(container) {
    container.querySelectorAll('.tldr-block').forEach((block) => {
      if (block.dataset.hydrated) return;
      const src = decodeSrc(block.dataset.tldrSource || '');
      const head = document.createElement('div');
      head.className = 'tldr-head';
      const chip = document.createElement('span');
      chip.className = 'tldr-ichip';
      chip.innerHTML = ICON.list;
      const label = document.createElement('span');
      label.className = 'tldr-label';
      label.textContent = 'TL;DR';
      head.appendChild(chip);
      head.appendChild(label);
      const body = document.createElement('div');
      body.className = 'tldr-body';
      body.innerHTML = sanitizeHTML(renderMarkdown(src));
      block.appendChild(head);
      block.appendChild(body);
      block.dataset.hydrated = '1';
    });
  }

  /** Render a ```decisions fence's markdown body into the amber "Needs your
      decision" card — same anatomy as the TL;DR card (icon-chip + eyebrow over
      a markdown body), keyed to the warn palette so it reads as a sibling. */
  function hydrateDecisions(container) {
    container.querySelectorAll('.decisions-block').forEach((block) => {
      if (block.dataset.hydrated) return;
      const src = decodeSrc(block.dataset.decisionsSource || '');
      const head = document.createElement('div');
      head.className = 'decisions-head';
      const chip = document.createElement('span');
      chip.className = 'decisions-ichip';
      chip.innerHTML = ICON.branch;
      const label = document.createElement('span');
      label.className = 'decisions-label';
      label.textContent = 'Needs your decision';
      head.appendChild(chip);
      head.appendChild(label);
      const body = document.createElement('div');
      body.className = 'decisions-body';
      body.innerHTML = sanitizeHTML(renderMarkdown(src));
      block.appendChild(head);
      block.appendChild(body);
      block.dataset.hydrated = '1';
    });
  }

  const CALLOUTS = {
    'decision needed': { cls: 'decision', icon: 'branch' },
    'decision': { cls: 'decision', icon: 'branch' },
    'risk': { cls: 'risk', icon: 'warning' },
  };

  /** Convert `> **Decision needed:** …` / `> **Risk:** …` blockquotes into
      icon-chip callouts. Runs after hydrateAdmonitions, on remaining blockquotes;
      keyed on the bolded lead so a plain quote is left untouched. */
  function hydrateCallouts(container) {
    container.querySelectorAll('blockquote').forEach((bq) => {
      const first = bq.firstElementChild;
      if (!first) return;
      const strong = first.querySelector('strong, b');
      if (!strong) return;
      const key = strong.textContent.trim().toLowerCase().replace(/:$/, '');
      const def = CALLOUTS[key];
      if (!def) return;
      const box = document.createElement('div');
      box.className = `callout ${def.cls}`;
      const chip = document.createElement('span');
      chip.className = 'co-ichip';
      chip.innerHTML = ICON[def.icon];
      const body = document.createElement('div');
      body.className = 'co-body';
      while (bq.firstChild) body.appendChild(bq.firstChild);
      box.appendChild(chip);
      box.appendChild(body);
      bq.replaceWith(box);
    });
  }

  function trOwnText(tr) {
    return [...tr.cells].map((c) => c.textContent.replace(/\s+/g, ' ').trim()).join(' | ');
  }

  const COMPONENTS = [
    ['.tldr-block', 'summary'],
    ['.decisions-block', 'decisions card'],
    ['.mermaid-block', 'mermaid diagram'],
    ['.nomnoml-block', 'nomnoml diagram'],
    ['.diff-block', 'diff'],
    ['.migration-block', 'migration'],
    ['.api-block', 'API exchange'],
    ['.openapi-block', 'OpenAPI spec'],
    ['.filetree-block', 'file tree'],
  ];

  function markCommentables(container) {
    for (const h of container.querySelectorAll('h2, h3, h4, h5, h6')) {
      h.id = h.id || slugify(h.textContent.trim());
    }
    for (const sel of [...COMPONENTS.map(([s]) => s), '.codewrap']) {
      container.querySelectorAll(sel).forEach((blk) => blk.classList.add('component-block'));
    }
    // Top-level table rows are commentable like list items. Each row's id is
    // derived from its cell text (so the anchor survives row reordering) with
    // a positional fallback for empty or duplicate rows. diff2html's internal
    // tables live inside .component-block wrappers and are never direct
    // children here, so only real markdown tables are tagged.
    const usedRowIds = new Set();
    let tableIdx = 0;
    for (const table of container.querySelectorAll(':scope > table')) {
      tableIdx++;
      let rowIdx = 0;
      for (const tr of table.querySelectorAll('tr')) {
        rowIdx++;
        const text = trOwnText(tr);
        let id = text ? `tr-${blockHash(text)}` : '';
        if (!id || usedRowIds.has(id)) id = `tr-${tableIdx}-${rowIdx}`;
        usedRowIds.add(id);
        tr.dataset.blockId = id;
        const hint = text.replace(/[<>]/g, '');
        tr.dataset.blockHint = hint.length > 118 ? hint.slice(0, 118) + '…' : hint;
      }
    }
  }

  function resolveImages(container, files) {
    for (const image of container.querySelectorAll('img')) {
      const src = image.getAttribute('src') ?? '';
      image.removeAttribute('srcset');
      if (Object.hasOwn(files, src)) image.setAttribute('src', files[src]);
      else if (!/^data:image\//i.test(src)) image.removeAttribute('src');
    }
    for (const source of container.querySelectorAll('picture source')) source.remove();
  }

  function showAnswers(container, answers) {
    for (const block of container.querySelectorAll('.question-block')) {
      const id = block.dataset.blockId;
      const answer = Object.hasOwn(answers, id) ? answers[id] : '';
      const form = block.querySelector('.q-form');
      const box = block.querySelector('.q-answered');
      form.hidden = true;
      box.hidden = false;
      box.innerHTML = answer
        ? `<span class="q-ans-label mono">${ICON.check} your answer</span>`
        : `<span class="q-ans-label mono q-ans-label-open">${ICON.help} unanswered</span>`;
      if (answer) {
        const text = document.createElement('span');
        text.className = 'q-ans';
        text.textContent = answer;
        box.append(text);
      }
    }
  }

  const { markdown, files, answers } = JSON.parse(document.querySelector('#visual-docs-data').textContent);
  const content = document.querySelector('#content');
  const fragment = document.createElement('template');
  fragment.innerHTML = sanitizeHTML(renderMarkdown(markdown));
  fragment.content.querySelector('h1')?.remove();
  resolveImages(fragment.content, files);
  content.append(fragment.content);

  hydrateAdmonitions(content);
  hydrateCallouts(content);
  hydrateTldr(content);
  hydrateDecisions(content);
  hydrateDiffs(content);
  hydrateMigrations(content);
  hydrateNomnoml(content);
  showAnswers(content, answers);
  resolveImages(content, files);
  markCommentables(content);

  const scheme = matchMedia('(prefers-color-scheme: dark)');
  function applyTheme() {
    const theme = scheme.matches ? 'dark' : 'light';
    document.documentElement.dataset.theme = theme;
    for (const style of document.querySelectorAll('#hljs-light, #hljs-dark')) {
      style.disabled = style.id !== 'hljs-' + theme;
    }
    initMermaid(theme);
    hydrateMermaid(content, () => document.documentElement.dataset.theme !== theme);
  }
  applyTheme();
  scheme.addEventListener('change', applyTheme);
})();
