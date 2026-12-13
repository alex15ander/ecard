#!/usr/bin/env python3
"""Validate a normalized official snapshot and replace only the data block of the eCard HTML."""
import argparse
import collections
import datetime as dt
import json
import re
from pathlib import Path
from urllib.parse import urlsplit

DATA = re.compile(r'(<script id="cancel-data" type="application/json">)([^<]*)(</script>)')
FIELDS = {"district", "buildingType", "rooms", "community", "saleDate", "cancelDate", "cancelType", "count"}
DISTRICTS = frozenset("中區 東區 南區 西區 北區 西屯區 南屯區 北屯區 豐原區 東勢區 大甲區 清水區 沙鹿區 梧棲區 后里區 神岡區 潭子區 大雅區 新社區 石岡區 外埔區 大安區 烏日區 大肚區 龍井區 霧峰區 太平區 大里區 和平區".split())

def valid_date(value):
    return isinstance(value, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", value) and dt.date.fromisoformat(value)

def normalize(p):
    data = json.loads(p.read_text(encoding="utf-8"))
    if set(data) - {"sourceUrl", "snapshotDate", "coverageLabel", "notes", "records"}:
        raise ValueError("Unexpected metadata field")
    src = urlsplit(data["sourceUrl"])
    if src.scheme != "https" or src.hostname not in {"lvr.land.moi.gov.tw","plvr.land.moi.gov.tw","data.gov.tw","olvr.land.moi.gov.tw"} or src.username:
        raise ValueError("Source must be an official Ministry of the Interior or open-data URL")
    if not valid_date(data["snapshotDate"]) or not str(data["coverageLabel"]).strip():
        raise ValueError("Snapshot date and coverage label are required")
    if not isinstance(data["records"], list) or not data["records"]:
        raise ValueError("Empty data cannot replace a working snapshot")
    if any(not isinstance(n,str) for n in data.get("notes",[])):
        raise ValueError("Notes must be strings")
    for i,r in enumerate(data["records"],1):
        if not isinstance(r,dict) or set(r)-FIELDS or "district" not in r or r["district"] not in DISTRICTS | {None}:
            raise ValueError(f"Unrecognized fields or district on record {i}")
        if r.get("rooms") is not None and (type(r["rooms"]) is not int or not 0 <= r["rooms"] <= 100):
            raise ValueError(f"Invalid room number on record {i}")
        if type(r.get("count",1)) is not int or r.get("count",1) <= 0:
            raise ValueError(f"Invalid case count on record {i}")
        for field in ("saleDate","cancelDate"):
            if r.get(field) is not None and not valid_date(r[field]):
                raise ValueError(f"Invalid {field} on record {i}")
        for field in ("buildingType","community","cancelType"):
            if r.get(field) is not None and not isinstance(r[field],str):
                raise ValueError(f"Invalid text field on record {i}")
    return data

def counts(data):
    return collections.Counter({
        d:sum(r.get("count",1) for r in data["records"] if (r["district"] or "未揭露")==d)
        for d in {r["district"] or "未揭露" for r in data["records"]}
    })

def main():
    a=argparse.ArgumentParser(description=__doc__)
    a.add_argument("snapshot",type=Path)
    a.add_argument("--site",type=Path,default=Path(__file__).resolve().parent.parent/"taichung-presale-cancellations.html")
    a.add_argument("--output",type=Path,help="Write a preview copy; omit for dry run")
    a.add_argument("--allow-shrink",action="store_true",help="Use only after confirming an official correction or coverage change")
    args=a.parse_args()
    data=normalize(args.snapshot)
    html=args.site.read_text(encoding="utf-8")
    match=list(DATA.finditer(html))
    if len(match)!=1:
        raise ValueError("Expected exactly one embedded data block")
    match=match[0]
    old=json.loads(match[2]) if match[2]!='__CANCEL_DATA_JSON__' else None
    cur=counts(data)
    prev=counts(old) if old else collections.Counter()
    if old and old["snapshotDate"]>data["snapshotDate"]:
        raise ValueError("Do not replace a newer snapshot")
    if old and cur.total()<prev.total() and not args.allow_shrink:
        raise ValueError("Total decreased. Confirm corrections and coverage before replacing.")
    encoded=json.dumps(data,ensure_ascii=False,separators=(",",":")).replace("<",r"\u003c")
    out=html[:match.start(2)]+encoded+html[match.end(2):]
    changed=[d for d in sorted(cur.keys()|prev.keys()) if cur[d]!=prev[d]]
    print(json.dumps({"publication_date":data["snapshotDate"],"old":prev.total(),"new":cur.total(),
        "district_changes":{d:[prev[d],cur[d]] for d in changed},"html_changed":out!=html},ensure_ascii=False))
    if args.output:
        if args.output.resolve()==args.site.resolve():
            raise ValueError("Use a separate output file, inspect it, then copy after validation")
        args.output.write_text(out,encoding="utf-8")

if __name__=="__main__":
    main()
