#!/usr/bin/env python3
"""Line-delimited JSON worker for Front Kits code generator.

The low-code studio keeps one Python process warm so exports don't need a fresh
interpreter per request. Protocol: stdin line {"args": ["--from-json", ...]}
-> stdout line {"code": 0, "stdout": "...", "stderr": "..."}.
"""
import contextlib
import io
import json
import runpy
import sys
from pathlib import Path

GENERATOR = Path(__file__).with_name("generate.py")


def run_one(args):
    out, err = io.StringIO(), io.StringIO()
    code = 0
    old_argv = sys.argv
    sys.argv = [str(GENERATOR)] + [str(a) for a in args]
    try:
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            runpy.run_path(str(GENERATOR), run_name="__main__")
    except SystemExit as exc:
        code = exc.code if isinstance(exc.code, int) else (0 if exc.code is None else 1)
    except BaseException as exc:  # noqa: BLE001 - report any generator failure to the caller
        code = 1
        err.write(f"{type(exc).__name__}: {exc}\n")
    finally:
        sys.argv = old_argv
    return {"code": code, "stdout": out.getvalue(), "stderr": err.getvalue()}


def main():
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
            res = run_one(req.get("args") or [])
        except Exception as exc:  # noqa: BLE001
            res = {"code": 1, "stdout": "", "stderr": str(exc)}
        sys.stdout.write(json.dumps(res, ensure_ascii=False) + "\n")
        sys.stdout.flush()


if __name__ == "__main__":
    main()
