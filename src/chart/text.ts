// Numbers and times in words.

import { timeAt, type Axis } from "../engine";
import { placeAt } from "./place";

export const DAY_MS = 86_400_000;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** How finely a time needs telling, from coarse to fine. */
const DETAIL = { year: 0, month: 1, day: 2, minute: 3, second: 4, ms: 5 };

/** Five figures at most, but never rounds a whole number to fewer than it has. */
export function valueText(value: number): string {
  if (needsPower(value)) {
    const [digits, power] = value.toExponential(4).split("e");
    return minus(`${Number(digits)}e${Number(power)}`);
  }
  return thousands(minus(Math.abs(value) < 10_000 ? String(Number(value.toPrecision(5))) : value.toFixed(0)));
}

/** To so many decimals at most, however many figures that makes. */
export function roundedText(value: number, decimals: number): string {
  const rounded = Number(value.toFixed(decimals));
  return needsPower(rounded) ? valueText(value) : thousands(minus(String(rounded)));
}

/** Too large or small to write out in full. */
function needsPower(value: number): boolean {
  const size = Math.abs(value);
  return size !== 0 && (size < 1e-4 || size >= 1e9);
}

const minus = (text: string) => text.replaceAll("-", "−");

/** Puts in the commas, from 10,000 up. */
export function thousands(text: string): string {
  return text.replace(/^−?\d{5,}/, (whole) => whole.replace(/\B(?=(\d{3})+$)/g, ","));
}

/** Where sample `i` falls, e.g. "Feb 2001" or "Harmonic 12". */
export function timeText(axis: Axis, i: number): string {
  return placeNamer([axis])(placeAt(axis, i));
}

/** Names places as finely as the finest of these axes needs, so that "2001" and "Feb 2001" don't mix. */
export function placeNamer(axes: Axis[]): (place: number) => string {
  if (axes[0]?.kind === "frequency") return (place) => `Harmonic ${place}`;
  const detail = finest(axes);
  return (place) => dateText(new Date(place), detail);
}

/** The same for programs to read: times as in ISO 8601, such as "2001-02", and harmonics as plain numbers. */
export function isoNamer(axes: Axis[]): (place: number) => string {
  if (axes[0]?.kind === "frequency") return String;
  const detail = finest(axes);
  return (place) => isoText(new Date(place), detail);
}

const finest = (axes: Axis[]) => Math.max(...axes.map(detailOf));

function detailOf(axis: Axis): number {
  if (axis.kind === "frequency") return DETAIL.year;
  if (axis.kind === "calendar") return axis.step % 12 === 0 && axis.start % 12 === 0 ? DETAIL.year : DETAIL.month;
  // If the first two fixed samples fall on whole minutes, say, so do the rest
  const times = axis.kind === "explicit" ? axis.times : [timeAt(axis, 0), timeAt(axis, 1)];
  let detail = DETAIL.day;
  for (const time of times) if (time % DAY_MS !== 0) detail = Math.max(detail, detailAt(time));
  return detail;
}

function detailAt(ms: number): number {
  if (ms % 1000 !== 0) return DETAIL.ms;
  if (ms % 60_000 !== 0) return DETAIL.second;
  if (ms % DAY_MS !== 0) return DETAIL.minute;
  const date = new Date(ms);
  if (date.getUTCDate() !== 1) return DETAIL.day;
  return date.getUTCMonth() === 0 ? DETAIL.year : DETAIL.month;
}

function dateText(date: Date, detail: number): string {
  const year = minus(String(date.getUTCFullYear()));
  if (detail === DETAIL.year) return year;
  const month = `${MONTHS[date.getUTCMonth()]} ${year}`;
  if (detail === DETAIL.month) return month;
  const day = `${date.getUTCDate()} ${month}`;
  return detail === DETAIL.day ? day : `${day} ${clockText(date, detail)}`;
}

function isoText(date: Date, detail: number): string {
  const day = date.toISOString().split("T")[0]!;
  if (detail === DETAIL.year) return day.slice(0, -6);
  if (detail === DETAIL.month) return day.slice(0, -3);
  return detail === DETAIL.day ? day : `${day}T${clockText(date, detail)}Z`;
}

function clockText(date: Date, detail: number): string {
  const clock = date.toISOString().split("T")[1]!;
  return clock.slice(0, detail === DETAIL.minute ? 5 : detail === DETAIL.second ? 8 : 12);
}

/** Labels for the ticks of a time axis: what changes from one to the next, and the year or date when that does.
 *  If that leaves months or days with no year among them, the first has it as well. */
export function tickTexts(times: number[]): string[] {
  const detail = Math.max(...times.map(detailAt));
  const texts = times.map((time) => {
    const date = new Date(time);
    const month = MONTHS[date.getUTCMonth()]!;
    if (detail === DETAIL.year || (detail === DETAIL.month && month === "Jan")) return dateText(date, DETAIL.year);
    if (detail === DETAIL.month) return month;
    const midnight = time % DAY_MS === 0;
    if (detail === DETAIL.day || (detail === DETAIL.minute && midnight)) return `${date.getUTCDate()} ${month}`;
    return clockText(date, detail);
  });
  const noJanuary = times.every((time) => new Date(time).getUTCMonth() !== 0);
  if (detail === DETAIL.day || (detail === DETAIL.month && noJanuary)) texts[0] = dateText(new Date(times[0]!), detail);
  return texts;
}
