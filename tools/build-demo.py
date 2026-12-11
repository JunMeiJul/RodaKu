#!/usr/bin/env python3
"""Builds dist/rodaku-demo.html: one self-contained file in DEMO mode (sample data in the browser, no server)."""
import re, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
html = (root / 'index.html').read_text()
html = html.replace('<link rel="manifest" href="manifest.webmanifest">\n', '')
html = re.sub(r'<link rel="(icon|apple-touch-icon)"[^>]*>\n', '', html)
html = re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*>\n', '', html)  # demo is one file with inline code
html = html.replace('<script src="vendor/supabase.js"></script>\n', '')
html = html.replace('<title>RodaKu</title>', '<title>RodaKu (demo)</title>\n<meta name="claude:search" content="RodaKu is a vehicle logbook for cars and motorcycles: log fuel fill-ups, expenses, services and income, then see fuel efficiency in km per liter and upcoming service reminders. This is a demo with sample data kept only in the browser. Dark green phone-style app with a speedometer gauge, bar and line charts, and a floating plus button. Similar to fuel log and car expense tracker apps.">')
css = (root / 'css' / 'app.css').read_text()
html = html.replace('<link rel="stylesheet" href="css/app.css">', '<style>\n' + css + '</style>')
def inline(m):
    name = m.group(1)
    body = "window.RK_CONFIG = { mode: 'demo' };" if name == 'config' else (root / 'js' / (name + '.js')).read_text()
    return '<script>\n' + body + '\n</script>'
html = re.sub(r'<script src="js/(\w+)\.js"></script>', inline, html)
out = root / 'dist'; out.mkdir(exist_ok=True)
(out / 'rodaku-demo.html').write_text(html)
print('wrote', out / 'rodaku-demo.html', len(html) // 1024, 'KB')
