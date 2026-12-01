import { test, expect } from "vitest";
import { distanceMeters, isWithinRadius } from "../src/lib/geo";

test("same point is zero distance", () => {
  expect(distanceMeters(-6.2, 106.8, -6.2, 106.8)).toBe(0);
});

test("one degree of latitude is about 111 km", () => {
  const d = distanceMeters(0, 0, 1, 0);
  expect(d).toBeGreaterThan(110000);
  expect(d).toBeLessThan(112000);
});

test("one degree of longitude at the equator is about 111 km", () => {
  const d = distanceMeters(0, 0, 0, 1);
  expect(d).toBeGreaterThan(110000);
  expect(d).toBeLessThan(112000);
});

test("Jakarta to Bandung is about 115 km", () => {
  const d = distanceMeters(-6.2088, 106.8456, -6.9175, 107.6191);
  expect(d).toBeGreaterThan(110000);
  expect(d).toBeLessThan(120000);
});

test("point inside a 100 m radius", () => {
  expect(isWithinRadius(-6.2001, 106.8, -6.2, 106.8, 100)).toBe(true);
});

test("point outside a 100 m radius", () => {
  expect(isWithinRadius(-6.202, 106.8, -6.2, 106.8, 100)).toBe(false);
});

test("point on the boundary counts as inside", () => {
  const lat = -6.2 + 100 / 111195;
  expect(isWithinRadius(lat, 106.8, -6.2, 106.8, 100)).toBe(true);
});
