"""Baut die ZIP für Freunde: das ganze Spiel in EINER HTML-Datei.
Grund: Beim Doppelklick in einer ZIP packt Windows nur die angeklickte Datei aus, js/ und vendor/ fehlen dann.
Aufruf: python -I -X utf8 tools/verschicken.py [ZIP-Pfad]"""
import re, os, sys, zipfile
sys.stdout.reconfigure(encoding='utf-8')
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
Z = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.expanduser('~'), 'Desktop', 'TREIBGUT Browser (verschicken).zip')
NAME = 'TREIBGUT - Spielen.html'
def lies(p):
    return open(os.path.join(R, p), encoding='utf-8-sig').read()
def rein(m):
    js = lies(m.group(1))
    assert not re.search(r'</script|<!--', js, re.I), m.group(1)
    return '<script>\n' + js + '\n</script>'
h = lies('index.html')
h = h.replace('<link rel="icon" href="icon.ico">', '')
S = r'<script src="([^"]+)"></script>'
assert not re.search(r'<(script|link|img)[^>]*(src|href)="(?!data:)', re.sub(S, '', h)), 'index.html braucht noch andere Dateien'
h, n = re.subn(S, rein, h)
assert n >= 12, n
with zipfile.ZipFile(Z + '.neu', 'w', zipfile.ZIP_DEFLATED) as o:
    o.writestr(NAME, h.encode('utf-8'))
os.replace(Z + '.neu', Z)
print(n, 'Skripte drin,', len(h.encode('utf-8')), 'Bytes, ZIP', os.path.getsize(Z))
