"""Reads the text files that data is published in. How each one is laid out is its "format" in sources.json."""
from __future__ import annotations

import csv
import math
import re
from decimal import Decimal, InvalidOperation
from itertools import zip_longest

from series import time_text

# Julian day that began at noon on 1 January 1970
JULIAN_1970 = 2_440_588


class FormatError(ValueError):
    """The text isn't laid out as sources.json says."""


def parse(text: str, settings: dict) -> dict[int, float | None]:
    """The samples by month since January of year 0, or by day since 1970 for the "days" layout. None is no data."""
    lines = text.splitlines()
    check_expected(lines, settings.get("expect", []))
    unit = "days" if settings["layout"] == "days" else "months"
    scale = Decimal(str(settings.get("scale", 1)))
    samples = {}
    for line, time, value in LAYOUTS[settings["layout"]](data_rows(lines, settings), settings):
        if time in samples:
            raise FormatError(f"line {line}: {time_text(time, unit)} is there twice")
        samples[time] = None if value is None else float(value * scale)
    if not samples:
        raise FormatError("there are no samples in it")
    return samples


def check_expected(lines, expected):
    squashed = [squash(line) for line in lines]
    for text in expected:
        if not any(squash(text) in line for line in squashed):
            raise FormatError(f'no line has "{text}", so its format may have changed')


def squash(text):
    return " ".join(text.split())


def data_rows(lines, settings):
    """The part of the file to read, as (line number, fields)."""
    numbered = list(enumerate(lines, 1))[settings.get("skip", 0):]
    if "after" in settings:
        numbered = numbered[find(numbered, settings["after"]) + 1:]
    if "before" in settings:
        numbered = numbered[:find(numbered, settings["before"])]
    return [(number, split(line)) for number, line in numbered if line.strip()]


def find(numbered, text):
    for i, (_, line) in enumerate(numbered):
        if text in line:
            return i
    raise FormatError(f'no line has "{text}", which marks where the data is')


def split(line):
    if "," in line:
        # NSIDC has commas inside quotes: "NSIDC-0051,NSIDC-0081"
        return [field.strip() for field in next(csv.reader([line], skipinitialspace=True))]
    # UAH leaves no space before a missing value: 1-999.000-999.000
    return re.sub(r"(?<=\d)-(?=\d+\.)", " -", line).split()


# Each layout takes the rows and gives (line number, time, value) for each sample, ignoring headings and notes.
# Values are Decimal until the end, so that adding and scaling them leaves no rounding errors.

def columns(rows, settings):
    for line, fields in rows:
        start = re.fullmatch(r"(\d{4})[-/](\d\d?)", fields[0]) or re.fullmatch(r"(\d{4}) (\d\d?)", " ".join(fields[:2]))
        if start:
            year, month = int(start[1]), int(start[2])
            if not 1 <= month <= 12:
                raise FormatError(f"line {line}: there is no month {month}")
            yield line, year * 12 + month - 1, value_in(line, fields, settings)


def days(rows, settings):
    for line, fields in rows:
        if re.fullmatch(r"\d{7}", fields[0]):
            yield line, int(fields[0]) - JULIAN_1970, value_in(line, fields, settings)


def years(rows, settings):
    for line, year, values in year_rows(rows, settings):
        for month, value in enumerate(values):
            yield line, year * 12 + month, value


def cru(rows, settings):
    both = list(year_rows(rows, settings))
    for (line, year, values), coverage in zip_longest(both[::2], both[1::2]):
        if coverage is None or coverage[1] != year:
            raise FormatError(f"line {line}: {year} has no line of coverage after it")
        for month, (value, covered) in enumerate(zip(values, coverage[2])):
            # Coverage is rounded, so 0 with a value isn't a gap; only 0 for both is
            yield line, year * 12 + month, value if value or covered else None


LAYOUTS = {"columns": columns, "years": years, "cru": cru, "days": days}


def year_rows(rows, settings):
    for line, fields in rows:
        if re.fullmatch(r"\d{4}", fields[0]):
            if len(fields) < 13:
                raise FormatError(f"line {line}: {fields[0]} has only {len(fields) - 1} of its 12 months")
            yield line, int(fields[0]), [number_in(line, fields, column, settings) for column in range(2, 14)]


def value_in(line, fields, settings):
    value = number_in(line, fields, settings["value"], settings)
    for key, sign in (("plus", 1), ("minus", -1)):
        if key in settings:
            other = number_in(line, fields, settings[key], settings)
            value = None if value is None or other is None else value + sign * other
    return value


def number_in(line, fields, column, settings):
    """The number in a column, counting from 1, or None if it means no data."""
    if column > len(fields):
        raise FormatError(f"line {line}: there is no column {column}")
    field = fields[column - 1]
    if not field.strip("*"):
        return None
    try:
        number = Decimal(field)
    except InvalidOperation:
        raise FormatError(f"line {line}: {field!r} is not a number") from None
    if number.is_nan() or float(number) in settings.get("missing", []):
        return None
    if math.isinf(float(number)):
        raise FormatError(f"line {line}: {field!r} is too big")
    return number
