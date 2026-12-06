"""Export only command logs and case outcomes; never upload raw browser payloads."""

import argparse
import json
import re
from pathlib import Path


def sanitize(text):
    text = re.sub(r"\x1b\[[0-?]*[ -/]*[@-~]", "", text)
    # Source code frames can include literal fixture credentials. Keep the error
    # description and file/line, but leave source inspection to the local checkout.
    text = re.sub(r"(?m)^\s*>?\s*\d+\s*\|.*(?:\n|$)", "", text)
    text = re.sub(r"(?m)^\s*\|\s*\^.*(?:\n|$)", "", text)
    text = re.sub(r"eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+", "[REDACTED JWT]", text)
    text = re.sub(r"(?i)(postgres(?:ql)?://)[^\s]+", r"\1[REDACTED CONNECTION]", text)
    text = re.sub(
        r'''(?i)(["']?(?:password|access_token|refresh_token|secret|authorization|cookie|set-cookie)["']?\s*[:=]\s*)(?:"[^"\n]*"|'[^'\n]*'|[^\s,;}]+)''',
        r"\1[REDACTED]", text,
    )
    return text


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=False)
    # Paths are a fixed allowlist. No env files, raw JSON/HTML, traces, screenshots,
    # request/response payloads, storage state, or arbitrary attachments are copied.
    for log in Path(".regression-logs").glob("*.log"):
        (args.output / log.name).write_text(sanitize(log.read_text(errors="replace")), encoding="utf-8")
    for index, log in enumerate(sorted(Path("frontend/test-results").glob("**/application*"))):
        if not log.is_file() or log.suffix not in (".log", ".txt"):
            continue
        (args.output / f"application-{index}.log").write_text(sanitize(log.read_text(errors="replace")), encoding="utf-8")

    report = Path("frontend/regression-report.json")
    lines = ["# Regression failure diagnostics", "", "See sanitized command logs for setup/build/assertion errors.",
             "Raw Playwright HTML, traces, screenshots, attachments and storage are excluded from uploads.", ""]
    if report.is_file():
        try:
            data = json.loads(report.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            data = {}
            lines.append("Playwright report incomplete: inspect launcher logs for the interrupted run.")
        def visit(suites, ancestors=()):
            for suite in suites:
                names = (*ancestors, suite.get("title", ""))
                for spec in suite.get("specs", []):
                    name = " > ".join(filter(None, (*names, spec["title"])))
                    for test in spec.get("tests", []):
                        for result in test.get("results", []):
                            lines.append(f"- {sanitize(name)}: {result['status']} ({result.get('duration', 0)} ms)")
                visit(suite.get("suites", []), names)
        visit(data.get("suites", []))
        if data.get("errors"):
            lines.append("\nPlaywright reported a global startup/runner error; see browser.log.")
    else:
        lines.append("Playwright report unavailable: inspect setup/install/launcher logs for failures before case execution.")
    (args.output / "cases.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
