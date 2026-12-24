#!/usr/bin/env python3
"""GB-W2-017 gate: no shell-string execution in src (excluding src/test).
Flags exec(/execSync( (shell parsing), spawn 'sh -c', and PowerShell -Command
string launches. execFile/execFileSync/spawn with argv arrays pass.
Usage: python3 scripts/check-shell-interpolation.py [root]  (default src)
Exit 1 if any offender found."""
import pathlib, re, sys
root = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "src")
patterns = [
    (re.compile(r"(?<![\w.])exec\s*\("), "exec() shell string"),
    (re.compile(r"\.exec\s*\("), "cp.exec() shell string"),
    (re.compile(r"(?<![\w.])execSync\s*\("), "execSync() shell string"),
    (re.compile(r"\.execSync\s*\("), "cp.execSync() shell string"),
    (re.compile(r"spawn\s*\([^)]*['\"]-c['\"]"), "spawn sh -c"),
    (re.compile(r"['\"]-Command['\"]"), "PowerShell -Command string"),
]
bad = []
for p in sorted(root.rglob("*.ts")):
    if "src/test" in str(p) or "/test/" in str(p):
        continue
    for i, line in enumerate(p.read_text(errors="ignore").splitlines(), 1):
        for rx, label in patterns:
            if rx.search(line):
                bad.append(f"{p}:{i}: {label}: {line.strip()[:120]}")
for b in bad:
    print("FAIL", b)
print(f"shell-interpolation check: {len(bad)} offender(s)")
sys.exit(1 if bad else 0)
