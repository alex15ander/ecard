#!/usr/bin/env python3
"""Pull aggregate GoatCounter stats and write stats/stats.json.

Reads GOATCOUNTER_TOKEN from the environment only. Never prints the token.
"""
from __future__ import annotations

import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

API = "https://alex15ander-ecard.goatcounter.com/api/v0"
TZ = ZoneInfo("Asia/Taipei")
OUT = Path(__file__).resolve().parent / "stats.json"
TOP_N = 15


def die(msg: str, code: int = 1) -> None:
    print(msg, file=sys.stderr)
    raise SystemExit(code)


def api_get(path: str, params: dict) -> dict:
    token = os.environ.get("GOATCOUNTER_TOKEN", "").strip()
    if not token:
        die("GOATCOUNTER_TOKEN is missing")
    qs = urllib.parse.urlencode(params, doseq=True)
    url = f"{API}{path}?{qs}"
    req = urllib.request.Request(
        url,
        headers={
            "Authorization": "Bearer " + token,
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
        method="GET",
    )
    try:
        with urllib.request.urlopen(req, timeout=45) as resp:
            return json.load(resp)
    except urllib.error.HTTPError as err:
        body = err.read().decode("utf-8", "replace")[:500]
        die(f"GoatCounter API {path} failed: HTTP {err.code}: {body}")
    except urllib.error.URLError as err:
        die(f"GoatCounter API {path} failed: {err.reason}")


def iso(dt: datetime) -> str:
    return dt.isoformat(timespec="seconds")


def pageviews(payload: dict) -> int:
    total = int(payload.get("total") or 0)
    events = int(payload.get("total_events") or 0)
    return max(0, total - events)


def daterange(start_date, days: int):
    for i in range(days):
        yield start_date + timedelta(days=i)


def fetch_hits(start: str, end: str) -> list:
    hits = []
    exclude = []
    for _ in range(20):
        params = {
            "start": start,
            "end": end,
            "limit": 100,
            "group": "day",
        }
        if exclude:
            params["exclude_paths"] = exclude
        data = api_get("/stats/hits", params)
        batch = data.get("hits") or []
        hits.extend(batch)
        if not data.get("more") or not batch:
            break
        exclude.extend(str(item.get("path_id")) for item in batch if item.get("path_id") is not None)
        time.sleep(0.35)
    return hits


def main() -> None:
    now = datetime.now(TZ).replace(minute=0, second=0, microsecond=0)
    today = now.date()
    start_30_date = today - timedelta(days=29)
    start_7_date = today - timedelta(days=6)
    # Date-only bounds are accepted by the API and avoid timezone encoding issues.
    start_30_s, start_7_s, end_s = start_30_date.isoformat(), start_7_date.isoformat(), today.isoformat()

    total_30 = api_get("/stats/total", {"start": start_30_s, "end": end_s})
    time.sleep(0.35)
    total_7 = api_get("/stats/total", {"start": start_7_s, "end": end_s})
    time.sleep(0.35)
    hits = fetch_hits(start_30_s, end_s)
    time.sleep(0.35)
    refs = api_get("/stats/toprefs", {"start": start_30_s, "end": end_s, "limit": 20})

    daily_map = {d.isoformat(): 0 for d in daterange(start_30_date, 30)}
    for row in total_30.get("stats") or []:
        day = str(row.get("day") or "")[:10]
        if day in daily_map:
            daily_map[day] = int(row.get("daily") or 0)

    pages = [
        {
            "path": item.get("path") or "",
            "title": item.get("title") or "",
            "views": int(item.get("count") or 0),
        }
        for item in hits
        if not item.get("event")
    ]
    clicks = [
        {
            "name": item.get("path") or item.get("title") or "",
            "views": int(item.get("count") or 0),
        }
        for item in hits
        if item.get("event")
    ]
    pages.sort(key=lambda x: x["views"], reverse=True)
    clicks.sort(key=lambda x: x["views"], reverse=True)
    sources = [
        {"name": item.get("name") or "", "views": int(item.get("count") or 0)}
        for item in (refs.get("stats") or [])
    ]

    payload = {
        "updated_at": datetime.now(TZ).isoformat(timespec="seconds"),
        "views": {
            "days_7": pageviews(total_7),
            "days_30": pageviews(total_30),
        },
        "daily": [{"date": day, "views": daily_map[day]} for day in sorted(daily_map)],
        "top_pages": pages[:TOP_N],
        "top_clicks": clicks[:TOP_N],
        "top_sources": sources[:TOP_N],
    }
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(
        "Wrote stats.json: views_7={days_7} views_30={days_30} pages={pages} clicks={clicks} sources={sources}".format(
            days_7=payload["views"]["days_7"],
            days_30=payload["views"]["days_30"],
            pages=len(payload["top_pages"]),
            clicks=len(payload["top_clicks"]),
            sources=len(payload["top_sources"]),
        )
    )


if __name__ == "__main__":
    main()
