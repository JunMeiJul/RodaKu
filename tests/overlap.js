() => {
  const root = document.getElementById('app'), bad = [];
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), items = [];
  while (tw.nextNode()) { const n = tw.currentNode, t = n.textContent.trim(); if (!t) continue; const el = n.parentElement; if (!el || el.closest('.scrim') || el.closest('.sr')) continue;
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none') continue; const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect(); if (b.width < 1 || b.height < 1) continue; items.push({ t: t.slice(0, 24), b, el }); }
  const sameLine = (a, c) => a.el === c.el;
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) { const a = items[i], c = items[j]; if (sameLine(a, c)) continue;
    const ox = Math.min(a.b.right, c.b.right) - Math.max(a.b.left, c.b.left), oy = Math.min(a.b.bottom, c.b.bottom) - Math.max(a.b.top, c.b.top);
    if (ox > 2 && oy > 4 && !(a.el.contains(c.el) || c.el.contains(a.el))) bad.push(`"${a.t}" x "${c.t}"`); }
  for (const it of items) if (it.b.right > innerWidth + 1 || it.b.left < -1) bad.push(`"${it.t}" outside width`);
  root.querySelectorAll('button,.chip,.badge,.lime,.row .t,.row .s').forEach((e) => { if (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflow !== 'hidden' && e.children.length === 0) bad.push(`"${e.textContent.trim().slice(0, 20)}" wider than its box`); });
  return bad;
}
