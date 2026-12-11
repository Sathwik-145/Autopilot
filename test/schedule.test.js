import test from "node:test";
import assert from "node:assert/strict";
import { nextRun } from "../worker/src/schedule.js";

test("same day later in India", () => {
  // 2026-12-10 08:00 IST = 02:30 UTC
  const r = nextRun("09:00", "Asia/Kolkata", [0,1,2,3,4,5,6], new Date("2026-12-10T02:30:00Z"));
  assert.equal(r.toISOString(), "2026-12-10T03:30:00.000Z");
});

test("rolls to tomorrow once passed", () => {
  const r = nextRun("09:00", "Asia/Kolkata", [], new Date("2026-12-10T03:30:00Z"));
  assert.equal(r.toISOString(), "2026-12-11T03:30:00.000Z");
});

test("skips disallowed weekdays", () => {
  // Thu 10 Dec 2026, only Mondays allowed -> Mon 14 Dec
  const r = nextRun("18:15", "Asia/Kolkata", [1], new Date("2026-12-10T02:30:00Z"));
  assert.equal(r.toISOString(), "2026-12-14T12:45:00.000Z");
});

test("handles DST zone", () => {
  // New York, 9:00 on 2026-03-09 (after DST starts on Mar 8) = 13:00 UTC
  const r = nextRun("09:00", "America/New_York", [], new Date("2026-03-09T05:00:00Z"));
  assert.equal(r.toISOString(), "2026-03-09T13:00:00.000Z");
});

test("bad zone falls back to UTC", () => {
  const r = nextRun("10:00", "Not/AZone", [], new Date("2026-12-10T09:00:00Z"));
  assert.equal(r.toISOString(), "2026-12-10T10:00:00.000Z");
});
