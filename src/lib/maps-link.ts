// Parsing coordinates out of a pasted Google Maps link, with no
// Maps API, key, or embedded map. The same parser runs in the
// browser for instant feedback and on the server on save, where
// the client values are never trusted.

export type MapsCoordinates = { lat: number; lng: number };

function inRange(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function fromPair(text: string | null): MapsCoordinates | null {
  if (!text) return null;
  const [latText, lngText] = text.split(",");
  const lat = Number(latText);
  const lng = Number(lngText);
  if (!inRange(lat, lng)) return null;
  return { lat, lng };
}

export function parseMapsLink(url: string): MapsCoordinates | null {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return null;
  }
  const params = parsed.searchParams;
  const fromParams =
    fromPair(params.get("q")) ??
    fromPair(params.get("query")) ??
    fromPair(params.get("ll"));
  if (fromParams) return fromParams;
  const atMatch = /\/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:,|\/|$)/.exec(
    parsed.pathname,
  );
  if (atMatch) {
    const coords = fromPair(`${atMatch[1]},${atMatch[2]}`);
    if (coords) return coords;
  }
  // The !3dLAT!4dLNG pair inside the data= blob, which sits in
  // the path (…/data=!3m…!3dLAT!4dLNG) or, rarely, in the query.
  const dataMatch = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(
    `${parsed.pathname}${parsed.search}`,
  );
  if (dataMatch) {
    const coords = fromPair(`${dataMatch[1]},${dataMatch[2]}`);
    if (coords) return coords;
  }
  return null;
}

export function isShortMapsLink(url: string): boolean {
  try {
    return new URL(url.trim()).hostname === "maps.app.goo.gl";
  } catch {
    return false;
  }
}

// A short link only redirects: follow it and hand back the
// resolved URL for parsing. Returns null when the link cannot
// be opened at all.
export async function resolveShortMapsLink(
  url: string,
  fetchFn: typeof fetch = fetch,
): Promise<string | null> {
  try {
    const response = await fetchFn(url, { redirect: "follow" });
    if (!response.ok) return null;
    return response.url;
  } catch {
    return null;
  }
}
