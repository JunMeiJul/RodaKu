"""Automated colour-contrast audit (WCAG AA) of every visible text in the demo, in light and dark mode, on all screens."""
import pathlib, sys
from playwright.sync_api import sync_playwright
F = pathlib.Path(__file__).resolve().parent.parent / 'dist' / 'rodaku-demo.html'
JS = r"""
() => {
  const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(',').map(parseFloat); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b), hi = Math.max(x, y), lo = Math.min(x, y); return (hi + .05) / (lo + .05); };
  const over = (top, bot) => ({ r: top.r * top.a + bot.r * (1 - top.a), g: top.g * top.a + bot.g * (1 - top.a), b: top.b * top.a + bot.b * (1 - top.a), a: 1 });
  // hero: linear-gradient(155deg, ink 0%, ink 38%, glow 135%): colour at the centre of the text element
  const heroColor = (hero, el) => { const h = hero.getBoundingClientRect(), r = el.getBoundingClientRect(), a = 155 * Math.PI / 180, dx = Math.sin(a), dy = -Math.cos(a);
    const L = Math.abs(h.width * dx) + Math.abs(h.height * dy), cx = r.left + r.width / 2 - (h.left + h.width / 2), cy = r.top + r.height / 2 - (h.top + h.height / 2);
    const tt = (cx * dx + cy * dy) / L + .5, k = tt <= .38 ? 0 : Math.min(1, (tt - .38) / .97), ink = [6, 35, 31], glow = [15, 118, 110];
    return { r: ink[0] + (glow[0] - ink[0]) * k, g: ink[1] + (glow[1] - ink[1]) * k, b: ink[2] + (glow[2] - ink[2]) * k, a: 1 }; };
  const bgOf = (el) => { const stack = []; for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') { stack.push(e.classList.contains('hero') ? heroColor(e, el) : { r: 15, g: 118, b: 110, a: 1 }); break; } // other gradients: lightest stop
      const c = parse(cs.backgroundColor); if (c && c.a > 0) { stack.push(c); if (c.a >= 1) break; } }
    let base = { r: 255, g: 255, b: 255, a: 1 }; for (let i = stack.length - 1; i >= 0; i--) base = over(stack[i], base); return base; };
  const bad = [], seen = new Set(), tw = document.createTreeWalker(document.getElementById('app'), NodeFilter.SHOW_TEXT);
  while (tw.nextNode()) { const n = tw.currentNode, t = n.textContent.trim(); if (!t) continue; const el = n.parentElement; if (!el || el.closest('svg') || el.closest('.sr')) continue;
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) continue; const r = el.getBoundingClientRect(); if (r.width < 1) continue;
    const fg = parse(cs.color), bg = bgOf(el); const cr = ratio(over(fg, bg), bg), size = parseFloat(cs.fontSize), bold = +cs.fontWeight >= 700, large = size >= 24 || (size >= 18.66 && bold);
    const need = large ? 3 : 4.5; const key = t.slice(0, 30) + cs.color + JSON.stringify(bg); if (cr < need && !seen.has(key)) { seen.add(key); bad.push(`${cr.toFixed(2)}:1 (need ${need}) "${t.slice(0, 32)}" ${cs.color} on rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})`); } }
  return bad;
}"""
ROUTES = ['beranda', 'pengingat', 'laporan', 'pengaturan', 'pengaturan/harga', 'tambah/bbm', 'tambah/biaya', 'tambah/servis', 'tambah/pemasukan', 'tambah/pengingat', 'tambah/kendaraan']
total = 0
with sync_playwright() as pw:
    br = pw.chromium.launch()
    for scheme in ('light', 'dark'):
        ctx = br.new_context(viewport={'width': 390, 'height': 844}, color_scheme=scheme, locale='id-ID'); pg = ctx.new_page(); pg.goto('file://' + str(F)); pg.wait_for_selector('.hero')
        found = []
        for r in ROUTES + ['laporan-transaksi']:
            pg.evaluate("location.hash='#/%s'" % ('laporan' if r == 'laporan-transaksi' else r)); pg.wait_for_timeout(120)
            if r == 'laporan-transaksi': pg.click('button[data-tab=transaksi]'); pg.wait_for_timeout(100)
            for b in pg.evaluate(JS): found.append(f'{r}: {b}')
            if scheme == 'dark' and r in ('beranda', 'tambah/bbm', 'laporan-transaksi', 'pengaturan'): pg.screenshot(path=f'/tmp/chk/dark_{r.replace("/", "_")}.png')
            if r == 'laporan-transaksi': pg.click('button[data-tab=ringkasan]')
        print(f'[{scheme}] contrast problems: {len(found)}'); [print('   ' + f) for f in found[:25]]; total += len(found); ctx.close()
    br.close()
sys.exit(1 if total else 0)
