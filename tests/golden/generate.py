#!/usr/bin/env python3
"""Capture reference results from the old `analyse` program, in analyse.json.

Usage: tests/golden/generate.py <old repo, e.g. ../world.wft>

The old source is built in a temporary directory with two changes, to numbers
only: results are printed to 15 digits instead of 6, and pi is exact.
"""
import json, pathlib, subprocess, sys, tempfile

old = pathlib.Path(sys.argv[1])
here = pathlib.Path(__file__).parent

source = (old / "analyse/analyse.cc").read_text()
for was, now in [("bool high_precision_date = false;", "bool high_precision_date = true;"),
                 ("setprecision(9)", "setprecision(15)"),
                 ("#define PI 3.14159265\n", "#define PI 3.14159265358979323846\n")]:
    assert source.count(was) == 1, was
    source = source.replace(was, now)

INPUT = "gistemp from 1979"
CASES = [
    "from 1990", "to 2000.5", "from 1990.25 to 2000.42", "last 100", "every 12",
    "scale -2.5", "offset 0.3", "normalise", "detrend 0.5", "derivative", "integral", "log",
    "mean 13", "mean 12", "isolate 13", "isolate 12", "compress 12", "trend",
    "window", "fourier", "fourier magnitude", "fourier inverse-fourier",
    "fourier low-pass 10 inverse-fourier", "fourier high-pass 3 low-pass 20 inverse-fourier",
    "window fourier from 1 to 25 magnitude", "mean 13 trend", "scale 2 offset -1 integral",
]
SIGNALS = ["sine 10", "square 10", "sawtooth 10", "triangle 10"]


def main():
    with tempfile.TemporaryDirectory() as tmp:
        tmp = pathlib.Path(tmp)
        (tmp / "analyse.cc").write_text(source)
        subprocess.run(["g++", "-std=c++14", "-O1", "-w", "-o", tmp / "analyse", tmp / "analyse.cc"], check=True)
        data = (old / "datasets/GLB.Ts+dSST.txt").read_bytes()

        def run(command, stdin=b""):
            out = subprocess.run([tmp / "analyse", *command.split()], input=stdin, capture_output=True, check=True)
            rows = [line.split("\t") for line in out.stdout.decode().splitlines() if line[0] != "#"]
            result = {"start": float(rows[0][0]), "values": [float(f"{float(r[1]):.12g}") for r in rows]}
            if len(rows[0]) > 2:
                result["imag"] = [float(f"{float(r[2]):.12g}") for r in rows]
            return result

        golden = {
            "input": run(INPUT, data),
            "steps": {case: run(f"{INPUT} {case}", data) for case in CASES},
            "signals": {case: run(case) for case in SIGNALS},
        }
    (here / "analyse.json").write_text(json.dumps(golden, separators=(",", ":")) + "\n")


main()
