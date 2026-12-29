import assert from "node:assert/strict";
import { test } from "node:test";
import {
  availabilityStatus,
  currentMonth,
  formatMonths,
  isAvailableIn,
  normalizeMonths,
  parseMonths,
  periodStart,
} from "./availability";

const ALL = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

test("no months means all year", () => {
  for (const month of ALL) assert.ok(isAvailableIn([], month));
  assert.equal(formatMonths([]), "All year");
  assert.deepEqual(normalizeMonths(ALL), []);
});

test("limits a recipe to its months", () => {
  assert.deepEqual(ALL.filter((m) => isAvailableIn([6, 7, 8, 9, 10], m)), [6, 7, 8, 9, 10]);
});

test("formats runs of months, also over New Year", () => {
  assert.equal(formatMonths([6, 7, 8, 9, 10]), "Jun–Oct");
  assert.equal(formatMonths([1, 2, 9, 10, 11, 12]), "Sep–Feb");
  assert.equal(formatMonths([5]), "May");
  assert.equal(formatMonths([5, 9, 10]), "May, Sep–Oct");
  assert.equal(formatMonths([1, 6, 12]), "Jun, Dec–Jan");
});

test("says when a recipe is back", () => {
  assert.equal(availabilityStatus([6, 7], 6), "Available now");
  assert.equal(availabilityStatus([6, 7], 3), "Back in June");
  assert.equal(availabilityStatus([6, 7], 12), "Back in June");
  assert.equal(availabilityStatus([1, 2, 9, 10, 11, 12], 5), "Back in September");
});

test("finds where the current or next period starts", () => {
  assert.equal(periodStart([1, 2, 9, 10, 11, 12], 1), 9);
  assert.equal(periodStart([1, 2, 9, 10, 11, 12], 5), 9);
  assert.equal(periodStart([5, 9, 10], 10), 9);
  assert.equal(periodStart([5, 9, 10], 12), 5);
  assert.equal(periodStart(ALL, 3), 4); // must end even if every month is listed
});

test("checks months from requests", () => {
  assert.deepEqual(parseMonths([10, 6, 6]), [6, 10]);
  assert.deepEqual(parseMonths([]), []);
  for (const bad of [undefined, null, "6", [0], [13], [1.5], ["6"], [null]]) {
    assert.equal(parseMonths(bad), null, JSON.stringify(bad));
  }
});

test("the month changes at midnight in Poland", () => {
  assert.equal(currentMonth(new Date("2026-05-31T21:59:00Z")), 5);
  assert.equal(currentMonth(new Date("2026-05-31T22:00:00Z")), 6);
});
