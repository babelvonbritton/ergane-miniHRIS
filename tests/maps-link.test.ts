import { test, expect } from "vitest";
import {
  isShortMapsLink,
  parseMapsLink,
  resolveShortMapsLink,
} from "../src/lib/maps-link";

const LAT = -6.2088;
const LNG = 106.8456;

test("?q=LAT,LNG parses", () => {
  expect(
    parseMapsLink(`https://www.google.com/maps?q=${LAT},${LNG}`),
  ).toEqual({ lat: LAT, lng: LNG });
});

test("?query=LAT,LNG parses", () => {
  expect(
    parseMapsLink(
      `https://www.google.com/maps/search/?api=1&query=${LAT},${LNG}`,
    ),
  ).toEqual({ lat: LAT, lng: LNG });
});

test("the /@LAT,LNG,17z/ path segment parses", () => {
  expect(
    parseMapsLink(`https://www.google.com/maps/@${LAT},${LNG},17z`),
  ).toEqual({ lat: LAT, lng: LNG });
});

test("?ll=LAT,LNG parses", () => {
  expect(
    parseMapsLink(`https://www.google.com/maps?ll=${LAT},${LNG}&z=17`),
  ).toEqual({ lat: LAT, lng: LNG });
});

test("the !3dLAT!4dLNG pair inside data= parses, even without an @ segment", () => {
  expect(
    parseMapsLink(
      `https://www.google.com/maps/place/Jakarta/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d${LAT}!4d${LNG}`,
    ),
  ).toEqual({ lat: LAT, lng: LNG });
});

test("a place name in q falls through to the @ segment", () => {
  expect(
    parseMapsLink(
      `https://www.google.com/maps/@${LAT},${LNG},17z?q=Jakarta`,
    ),
  ).toEqual({ lat: LAT, lng: LNG });
});

test("links without coordinates return null", () => {
  expect(parseMapsLink("https://www.google.com/maps")).toBeNull();
  expect(
    parseMapsLink("https://www.google.com/maps?q=Jakarta"),
  ).toBeNull();
  expect(parseMapsLink("not a url")).toBeNull();
  expect(parseMapsLink("")).toBeNull();
});

test("out-of-range coordinates are rejected", () => {
  expect(parseMapsLink("https://www.google.com/maps?q=91,0")).toBeNull();
  expect(
    parseMapsLink("https://www.google.com/maps?q=-6.2,181"),
  ).toBeNull();
  expect(
    parseMapsLink("https://www.google.com/maps/@91,0,17z"),
  ).toBeNull();
});

test("only maps.app.goo.gl counts as a short link", () => {
  expect(isShortMapsLink("https://maps.app.goo.gl/abc123")).toBe(true);
  expect(isShortMapsLink("https://www.google.com/maps")).toBe(false);
  expect(isShortMapsLink("not a url")).toBe(false);
});

test("resolving a short link follows the redirect and parses the target", async () => {
  const target = `https://www.google.com/maps/@${LAT},${LNG},17z`;
  const fetchFn = (async () => ({
    ok: true,
    url: target,
  })) as unknown as typeof fetch;
  const resolved = await resolveShortMapsLink(
    "https://maps.app.goo.gl/abc123",
    fetchFn,
  );
  expect(resolved).toBe(target);
  expect(parseMapsLink(resolved!)).toEqual({ lat: LAT, lng: LNG });
});

test("a short link that cannot be opened resolves to null", async () => {
  const failing = (async () => {
    throw new Error("network down");
  }) as unknown as typeof fetch;
  expect(
    await resolveShortMapsLink("https://maps.app.goo.gl/abc123", failing),
  ).toBeNull();
  const notOk = (async () => ({
    ok: false,
    url: "https://maps.app.goo.gl/abc123",
  })) as unknown as typeof fetch;
  expect(
    await resolveShortMapsLink("https://maps.app.goo.gl/abc123", notOk),
  ).toBeNull();
});
