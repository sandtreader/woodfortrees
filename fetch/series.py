"""Evenly spaced samples, as the app takes them: {"axis": {...}, "values": [...]}, with None for gaps.
The axis is one of those in src/engine/types.ts."""
from __future__ import annotations

from datetime import date, timedelta
from statistics import fmean

DAY_MS = 86_400_000

# More of the old samples than this turning into gaps means something is wrong
MOST_NEW_GAPS = 0.05


def month_index(year: int, month: int) -> int:
    """Months since January of year 0. `month` counts from 1."""
    return year * 12 + month - 1


def read_month(text: str) -> int:
    """The index of the month in "2000-01" or "2000-01-31"."""
    year, month = text.split("-")[:2]
    return month_index(int(year), int(month))


def time_text(time: int, unit: str) -> str:
    """2000-01 for a month since year 0, or 2000-01-31 for a day since 1970."""
    if unit == "days":
        return str(date(1970, 1, 1) + timedelta(days=time))
    return f"{time // 12:04}-{time % 12 + 1:02}"


def to_series(samples: dict[int, float | None], unit: str = "months") -> dict:
    """Puts samples from parse() in order, with None wherever one is missing, but not at the ends."""
    present = [time for time, value in samples.items() if value is not None]
    if not present:
        raise ValueError("there are no values in it, only gaps")
    first, last = min(present), max(present)
    if unit == "days":
        axis = {"kind": "fixed", "start": first * DAY_MS, "step": DAY_MS}
    else:
        axis = {"kind": "calendar", "start": first, "step": 1}
    return {"axis": axis, "values": [samples.get(time) for time in range(first, last + 1)]}


def last_time(series: dict) -> int:
    return series["axis"]["start"] + (len(series["values"]) - 1) * series["axis"]["step"]


def span(series: dict) -> tuple[str, str]:
    """When the first and last samples are, as text."""
    first, last = series["axis"]["start"], last_time(series)
    if series["axis"]["kind"] == "fixed":
        return time_text(first // DAY_MS, "days"), time_text(last // DAY_MS, "days")
    return time_text(first, "months"), time_text(last, "months")


def is_late(series: dict, today: date, months: int = 3) -> bool:
    """Whether that many whole months have gone by since the end of the month of the last sample."""
    ended = read_month(span(series)[1]) + 1
    return month_index(today.year, today.month) > ended + months


def what_is_wrong(new: dict, old: dict | None) -> str | None:
    """Why the new data looks like a fault at the source, next to the old. None if it looks all right."""
    if old is None:
        return None
    if any(new["axis"][key] != old["axis"][key] for key in ("kind", "step")):
        return "has a different step between samples"
    (new_start, new_end), (old_start, old_end) = span(new), span(old)
    if new["axis"]["start"] > old["axis"]["start"]:
        return f"starts later than it did: {new_start}, was {old_start}"
    if last_time(new) < last_time(old):
        return f"ends earlier than it did: {new_end}, was {old_end}"

    lead = (old["axis"]["start"] - new["axis"]["start"]) // new["axis"]["step"]
    present = [i for i, value in enumerate(old["values"]) if value is not None]
    lost = sum(new["values"][lead + i] is None for i in present)
    if lost > len(present) * MOST_NEW_GAPS:
        return f"{lost} of the {len(present)} values it had are now gaps"
    return None


def average(monthly: list[dict], baseline: tuple[str, str]) -> dict:
    """The mean of several monthly series, each first shifted to average zero from the first month of the baseline to
    the last. Covers the months they all have."""
    shifted = [shift_to_zero(series, *map(read_month, baseline)) for series in monthly]
    samples = {}
    for month in set.intersection(*map(set, shifted)):
        values = [by_month[month] for by_month in shifted]
        samples[month] = None if None in values else round(fmean(values), 6)
    return to_series(samples)


def shift_to_zero(series: dict, first: int, last: int) -> dict[int, float | None]:
    """Values by month, less their mean from `first` to `last`."""
    by_month = dict(enumerate(series["values"], series["axis"]["start"]))
    if first not in by_month or last not in by_month:
        raise ValueError(f"{' to '.join(span(series))} doesn't cover the whole baseline")
    base = [by_month[month] for month in range(first, last + 1) if by_month[month] is not None]
    if not base:
        raise ValueError("there is nothing but gaps in the baseline")
    mean = fmean(base)
    return {month: None if value is None else value - mean for month, value in by_month.items()}
