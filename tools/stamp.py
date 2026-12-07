"""Adds ?v=<time> to the panel's own CSS and JS links so browsers load new versions straight away.
Run before each push: python3 tools/stamp.py"""
import re, time, os
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
v = time.strftime("%Y%m%d%H%M%S")
for page in ("app/index.html", "demo/index.html", "index.html"):
    p = os.path.join(root, page)
    if not os.path.exists(p):
        continue
    s = open(p, encoding="utf-8").read()
    s2 = re.sub(r'((?:href|src)="(?!https?:)[^"?]+\.(?:css|js))(\?v=\d+)?"', lambda m: f'{m.group(1)}?v={v}"', s)
    if s2 != s:
        open(p, "w", encoding="utf-8").write(s2)
print("stamped", v)
