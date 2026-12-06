"""Export sanitized logs, case outcomes and payload-free Playwright timelines."""

import argparse
import json
import math
import re
import zipfile
from pathlib import Path
from urllib.parse import urlsplit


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


# Deliberately pinned to Playwright 1.58.2 / trace v8. This is a new, lossy
# timeline, not a scrubbed copy: no input string is copied into the output.
# Unknown fields/events/resources are ignored. Unknown format versions fail shut.
ACTION_NAMES = {
    ("Frame", "goto"): "Page.goto",
    ("Frame", "fill"): "Locator.fill",
    ("Frame", "click"): "Locator.click",
    ("Frame", "press"): "Locator.press",
    ("Frame", "expect"): "Assertion.expect",
    ("Page", "close"): "Page.close",
    ("BrowserContext", "newPage"): "BrowserContext.newPage",
    ("APIRequestContext", "fetch"): "APIRequestContext.fetch",
}


def number(value):
    if type(value) not in (int, float) or not math.isfinite(value) or not 0 <= value <= 1e15:
        raise ValueError("Invalid trace timing")
    return value


def export_trace(source, target):
    events = []
    network = []
    next_id = 0
    with zipfile.ZipFile(source) as archive:
        traces = [name for name in archive.namelist() if name.endswith(".trace")]
        if not traces:
            raise ValueError("Missing trace stream")
        for name in traces:
            raw = [json.loads(line) for line in archive.read(name).splitlines() if line]
            if not raw or not all(isinstance(event, dict) for event in raw) or raw[0].get("type") != "context-options" or raw[0].get("version") != 8 or raw[0].get("playwrightVersion") != "1.58.2":
                raise ValueError("Unsupported Playwright trace format")
            # Flatten into one context; no raw parent/step/page ids cross the boundary.
            context = {
                "version": 8, "type": "context-options", "origin": "library",
                "browserName": "chromium", "playwrightVersion": "1.58.2",
                "options": {}, "platform": "linux", "wallTime": 0,
                "monotonicTime": 0, "sdkLanguage": "javascript",
                "contextId": "safe-context",
            }
            if not events:
                events.append(context)
            calls = {}
            for event in raw[1:]:
                if event.get("type") == "before":
                    next_id += 1
                    call_id = f"call-{next_id}"
                    calls[event["callId"]] = call_id
                    label = ACTION_NAMES.get((event.get("class"), event.get("method")), "Recorded action")
                    events.append({"type": "before", "callId": call_id,
                                   "startTime": number(event["startTime"]),
                                   "class": "Page", "method": "safeAction",
                                   "apiName": label, "title": label, "params": {}})
                elif event.get("type") == "after" and event.get("callId") in calls:
                    safe = {"type": "after", "callId": calls[event["callId"]],
                            "endTime": number(event["endTime"])}
                    if event.get("error"):
                        safe["error"] = {"name": "Error", "message": "Action failed (details withheld)"}
                    events.append(safe)
        for name in archive.namelist():
            if not name.endswith(".network"):
                continue
            for line in archive.read(name).splitlines():
                event = json.loads(line)
                if not isinstance(event, dict):
                    raise ValueError("Invalid network event")
                if event.get("type") != "resource-snapshot":
                    continue
                snapshot = event["snapshot"]
                request, response = snapshot["request"], snapshot["response"]
                method = request.get("method")
                if method not in ("GET", "POST", "PUT", "DELETE", "OPTIONS", "HEAD", "PATCH"):
                    method = "OTHER"
                path = urlsplit(request.get("url", "")).path
                route = "/withheld"
                for template in ("/api/auth/signup", "/api/auth/login", "/api/auth/logout", "/api/auth/refresh",
                                 "/api/topics/", "/api/posts/", "/api/comments/",
                                 "/api/topics/:id", "/api/posts/:id", "/api/comments/:id",
                                 "/api/topics/:id/posts", "/api/posts/:id/comments"):
                    if re.fullmatch(re.escape(template).replace(":id", "[0-9]+"), path):
                        route = template
                        break
                status = response.get("status")
                if type(status) is not int or not 0 <= status <= 599:
                    raise ValueError("Invalid network status")
                network.append({"type": "resource-snapshot", "snapshot": {
                    "_monotonicTime": number(snapshot["_monotonicTime"]),
                    "startedDateTime": "1970-01-01T00:00:00.000Z", "time": number(snapshot["time"]),
                    "request": {"method": method, "url": "https://diagnostic.invalid" + route,
                                "httpVersion": "HTTP/1.1", "headers": [], "cookies": [],
                                "queryString": [], "headersSize": -1, "bodySize": -1},
                    "response": {"status": status, "statusText": "", "httpVersion": "HTTP/1.1",
                                 "headers": [], "cookies": [], "content": {"size": 0, "mimeType": ""},
                                 "redirectURL": "", "headersSize": -1, "bodySize": -1},
                    "cache": {}, "timings": {"send": 0, "wait": number(snapshot["time"]), "receive": 0},
                }})
    # Construct ZIP only after complete validation, so refusal leaves no artifact.
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("safe.trace", "".join(json.dumps(event) + "\n" for event in events))
        archive.writestr("safe.network", "".join(json.dumps(event) + "\n" for event in network))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=False)
    # Paths are a fixed allowlist. No env files, raw JSON/HTML, screenshots,
    # request/response payloads, storage state, or arbitrary attachments are copied.
    for log in Path(".regression-logs").glob("*.log"):
        (args.output / log.name).write_text(sanitize(log.read_text(errors="replace")), encoding="utf-8")
    for index, log in enumerate(sorted(Path("frontend/test-results").glob("**/application*"))):
        if not log.is_file() or log.suffix not in (".log", ".txt"):
            continue
        (args.output / f"application-{index}.log").write_text(sanitize(log.read_text(errors="replace")), encoding="utf-8")

    trace_names = {}
    for index, trace in enumerate(sorted(Path("frontend/test-results").glob("**/trace.zip"))):
        try:
            export_trace(trace, args.output / f"timeline-{index + 1}.zip")
            trace_names[trace.resolve()] = f"timeline-{index + 1}.zip"
        except (ValueError, KeyError, TypeError, AttributeError, OverflowError, zipfile.BadZipFile):
            # Never fall back to copying a raw trace, or print its unsafe path/data.
            (args.output / f"timeline-{index + 1}-withheld.txt").write_text(
                "Trace withheld: unsupported or malformed Playwright 1.58.2/v8 trace.\n", encoding="utf-8")

    report = Path("frontend/regression-report.json")
    lines = ["# Regression failure diagnostics", "", "See sanitized command logs for setup/build/assertion errors.",
             "Timeline ZIPs retain action types, timings, generic failures and payload-free network timings; raw payloads are excluded.", ""]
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
                            timelines = [trace_names[Path(attachment["path"]).resolve()]
                                         for attachment in result.get("attachments", [])
                                         if attachment.get("path") and Path(attachment["path"]).resolve() in trace_names]
                            detail = f"; timeline: {', '.join(timelines)}" if timelines else ""
                            lines.append(f"- {sanitize(name)}: {result['status']} ({result.get('duration', 0)} ms){detail}")
                visit(suite.get("suites", []), names)
        visit(data.get("suites", []))
        if data.get("errors"):
            lines.append("\nPlaywright reported a global startup/runner error; see browser.log.")
    else:
        lines.append("Playwright report unavailable: inspect setup/install/launcher logs for failures before case execution.")
    (args.output / "cases.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
