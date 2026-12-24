function threadRevisions(threads) {
  const revisions = new Map();
  for (const thread of threads) {
    let hash = revisions.get(thread.pageId) ?? 2166136261;
    const data = JSON.stringify(thread);
    for (let i = 0; i < data.length; i++) {
      hash = Math.imul(hash ^ data.charCodeAt(i), 16777619);
    }
    revisions.set(thread.pageId, hash);
  }
  return revisions;
}

let lastThreads;
let revisions;
let prefix;
const seen = new Map();

export function onPageSeen(refresh) {
  window.addEventListener('storage', ({ key }) => {
    if (!prefix || !key?.startsWith(prefix)) return;
    const id = key.slice(prefix.length);
    seen.delete(id);
    refresh(id);
  });
}

export function unseenPages(workspace, threads, route) {
  if (lastThreads !== threads) {
    revisions = threadRevisions(threads);
    lastThreads = threads;
  }
  const key = 'visual-canvas:seen:' + workspace.workspaceId;
  let first = false;
  if (prefix !== key + ':') {
    prefix = key + ':';
    seen.clear();
    first = true;
    try {
      first = !localStorage.getItem(key);
    } catch {}
  }

  const unseen = new Set();
  for (const page of workspace.pages) {
    const revision = page.revision + ':' + (revisions.get(page.id) ?? '');
    const pageKey = prefix + page.id;
    if (!first && !seen.has(page.id)) {
      try {
        seen.set(page.id, localStorage.getItem(pageKey));
      } catch {}
    }
    if (seen.get(page.id) === revision) continue;
    if (first || page.id === route) {
      seen.set(page.id, revision);
      try {
        localStorage.setItem(pageKey, revision);
      } catch {}
    } else {
      unseen.add(page.id);
    }
  }
  if (first) {
    try {
      localStorage.setItem(key, '1');
    } catch {}
  }
  return unseen;
}
