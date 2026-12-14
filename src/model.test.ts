import { it, expect } from "vitest";
import { route, routes, library } from "./model";
it("resolves deep links and falls back safely", () => {
  for (const key of routes) expect(route("#" + key)).toBe(key);
  expect(route("#unknown")).toBe("home");
});
it("separates personal and shared examples", () => {
  expect(library(1).map((e) => e.name)).toEqual([
    "Goblet squat",
    "Romanian deadlift",
  ]);
  expect(library(2).map((e) => e.name)).toEqual([
    "Bench press",
    "Lat pulldown",
  ]);
  expect(library(0)).toHaveLength(4);
});
