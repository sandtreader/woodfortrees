#!/usr/bin/env python3
"""Fetches every dataset in sources.json, and writes them and a catalogue for the app. Run daily by cron, which emails
whatever it prints, so it prints only problems."""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from http.client import HTTPException
from pathlib import Path
from threading import Lock
from typing import Callable, Iterable
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

from parsers import parse
from series import average, is_late, span, to_series, what_is_wrong

Get = Callable[[str], str]

USER_AGENT = "Mozilla/5.0 (compatible; dataset-fetcher/1.0)"
TIMEOUT_S = 30
RETRY_AFTER_S = 5

# Settings that are only for the fetcher
NOT_IN_CATALOGUE = {"family", "format", "version", "mean", "baseline"}


def run(sources: dict, out: Path, get: Get, today: date, accept: Iterable[str] = ()) -> list[str]:
    """Updates the files in `out`, and returns the problems. Datasets in `accept` may get shorter."""
    out.mkdir(parents=True, exist_ok=True)
    last_catalogue = read_json(out / "catalogue.json") or {"datasets": []}
    last_entries = {entry["id"]: entry for entry in last_catalogue["datasets"]}
    get_once = once_each(get)

    def update(settings):
        return update_dataset(settings, last_entries.get(settings["id"], {}), out, get_once, today, accept)

    datasets = [{**sources["families"][d["family"]], **d} for d in sources["datasets"]]
    fetched = [d for d in datasets if "mean" not in d]
    # Enough threads that those waiting for one host never hold up another
    with ThreadPoolExecutor(max_workers=len(fetched) or 1) as pool:
        results = list(pool.map(update, fetched))
    results += [update(d) for d in datasets if "mean" in d]

    entries = {entry["id"]: entry for entry, _ in results}
    write_json(out / "catalogue.json", {
        "datasets": [entries[d["id"]] for d in datasets], "unsupported": sources["unsupported"]})
    return [problem for _, problem in results if problem]


def update_dataset(settings, last_entry, out, get, today, accept):
    """Writes the dataset's file if it has changed. Returns its catalogue entry, and the problem or None."""
    dataset_id = settings["id"]
    path = out / f"{dataset_id}.json"
    old = None
    # What the catalogue says about the copy we have, which stays true if we can't get a new one
    about = {key: last_entry[key] for key in ("url", "version", "fetched", "changed") if key in last_entry}
    try:
        old = read_json(path)
        if "mean" in settings:
            series, origin = average_of(settings, out), {}
            if series is None:
                return catalogue_entry(settings, old, about, today), None
        else:
            series, origin = fetch_series(settings, get)
            wrong = None if dataset_id in accept else what_is_wrong(series, old)
            if wrong:
                raise ValueError(wrong)
        new = {"id": dataset_id, **series}
        changed = about.get("changed", str(today)) if new == old else str(today)
        entry = catalogue_entry(settings, new, {**origin, "fetched": str(today), "changed": changed}, today)
        if new != old:
            write_json(path, new)
        return entry, None
    except Exception as error:
        problem = f"{dataset_id}: {reason(error)}"
        if old and "fetched" in about:
            problem += f" (last good copy: {about['fetched']})"
        return catalogue_entry(settings, old, about, today), problem


def fetch_series(settings, get):
    """The series, and the address and version it came from."""
    origin = {"url": settings["url"]}
    if "version" in settings:
        origin["version"] = newest_version(get(settings["version"]["page"]), settings["version"]["pattern"])
        origin["url"] = settings["url"].replace("{version}", origin["version"])
    # NSIDC has a file for all the Januaries, and so on. Without {month}, these are all the same one
    urls = dict.fromkeys(origin["url"].replace("{month}", f"{month:02}") for month in range(1, 13))
    samples = {}
    for url in urls:
        samples.update(parse(get(url), settings["format"]))
    return to_series(samples, "days" if settings["format"]["layout"] == "days" else "months"), origin


def average_of(settings, out):
    """Worked out from the files already written. None if one has never been fetched, which is reported for itself."""
    copies = [read_json(out / f"{source}.json") for source in settings["mean"]]
    return None if None in copies else average(copies, settings["baseline"])


def newest_version(page: str, pattern: str) -> str:
    """The highest version number on a web page. The pattern's group is the number, such as 5.2.0.0."""
    versions = re.findall(pattern, page)
    if not versions:
        raise ValueError("there is no version number on its page")
    return max(versions, key=lambda version: [int(part) for part in version.split(".")])


def catalogue_entry(settings, data, about, today):
    entry = {key: value for key, value in settings.items() if key not in NOT_IN_CATALOGUE}
    if "mean" in settings:
        entry["sources"] = settings["mean"]
    if "version" in settings:
        del entry["url"]  # no use without the version, so `about` has the full one
    if data:
        start, end = span(data)
        late = is_late(data, today, settings.get("lateAfter", 3))
        status = "retired" if settings.get("retired") else "late" if late else "live"
        entry.update({"status": status, "start": start, "end": end, "samples": len(data["values"]), **about})
    else:
        entry["status"] = "unavailable"
    if "{month}" in entry.get("url", ""):
        # There are twelve files, so link to the directory they are in
        entry["url"] = entry["url"].split("{month}")[0].rpartition("/")[0] + "/"
    return entry


def reason(error):
    """In one line. Names the kind of error if it is likely to be a bug."""
    text = " ".join(str(error).split())
    return text if text and isinstance(error, (OSError, ValueError)) else f"{type(error).__name__}: {text}"


def read_json(path):
    """None if there is no file, or nothing readable in it, so that the next good fetch replaces it."""
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (FileNotFoundError, ValueError):
        return None


def write_json(path, data):
    """Swaps the new file in whole, so that nobody ever gets half of it."""
    text = json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    handle, temporary = tempfile.mkstemp(dir=path.parent, suffix=".tmp")
    try:
        with open(handle, "w", encoding="utf-8") as file:
            file.write(text)
        os.chmod(temporary, 0o644)  # mkstemp lets only us read it, not the web server
        os.replace(temporary, path)
    except BaseException:
        os.unlink(temporary)
        raise


def once_each(get: Get) -> Get:
    """The same, but asks for each address only once, even if it fails, and each host for one thing at a time."""
    answers = {}
    locks = {}

    def get_once(url):
        with locks.setdefault(urlsplit(url).hostname, Lock()):
            if url not in answers:
                try:
                    answers[url] = get(url)
                except Exception as error:
                    answers[url] = error
        if isinstance(answers[url], Exception):
            raise answers[url]
        return answers[url]

    return get_once


def get(url: str) -> str:
    """The text at an address. Tries twice, unless the server says the request itself is wrong."""
    request = Request(url, headers={"User-Agent": USER_AGENT})
    for last_try in (False, True):
        try:
            with urlopen(request, timeout=TIMEOUT_S) as response:
                return response.read().decode("utf-8", errors="replace")
        except (OSError, HTTPException) as error:
            refused = isinstance(error, HTTPError) and error.code < 500
            if refused or last_try:
                raise OSError(f"{error} from {url}") from error
        time.sleep(RETRY_AFTER_S)


def main() -> int:
    sources = json.loads((Path(__file__).parent / "sources.json").read_text(encoding="utf-8"))
    parser = argparse.ArgumentParser(description="Fetches the datasets in sources.json.")
    parser.add_argument("out", type=Path, metavar="OUT", help="directory to write them in")
    parser.add_argument("--accept", nargs="+", action="extend", default=[], metavar="ID",
                        help="take these as they are now, even if they are shorter than the last good copy")
    args = parser.parse_args()
    unknown = set(args.accept) - {d["id"] for d in sources["datasets"]}
    if unknown:
        parser.error(f"no such dataset: {', '.join(sorted(unknown))}")

    problems = run(sources, args.out, get, date.today(), args.accept)
    for problem in problems:
        print(problem, file=sys.stderr)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
