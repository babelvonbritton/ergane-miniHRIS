import { test, expect } from "vitest";
import { inflateSync } from "node:zlib";
import { crc32, createZip } from "../src/lib/zip";

// A minimal ZIP reader for the test: walks the local file headers,
// checks the CRC, and inflates each entry.
function readZip(zip: Buffer): { name: string; data: Buffer }[] {
  const entries: { name: string; data: Buffer }[] = [];
  let offset = 0;
  while (zip.readUInt32LE(offset) === 0x04034b50) {
    const method = zip.readUInt16LE(offset + 8);
    const crc = zip.readUInt32LE(offset + 14);
    const compressedSize = zip.readUInt32LE(offset + 18);
    const size = zip.readUInt32LE(offset + 22);
    const nameLength = zip.readUInt16LE(offset + 26);
    const extraLength = zip.readUInt16LE(offset + 28);
    const name = zip
      .subarray(offset + 30, offset + 30 + nameLength)
      .toString("utf-8");
    const dataStart = offset + 30 + nameLength + extraLength;
    const compressed = zip.subarray(
      dataStart,
      dataStart + compressedSize,
    );
    const data = method === 8 ? inflateSync(compressed) : compressed;
    expect(data.length).toBe(size);
    expect(crc32(data)).toBe(crc);
    entries.push({ name, data });
    offset = dataStart + compressedSize;
  }
  // The central directory follows the local entries.
  while (zip.readUInt32LE(offset) === 0x02014b50) {
    const nameLength = zip.readUInt16LE(offset + 28);
    const extraLength = zip.readUInt16LE(offset + 30);
    const commentLength = zip.readUInt16LE(offset + 32);
    offset += 46 + nameLength + extraLength + commentLength;
  }
  expect(zip.readUInt32LE(offset)).toBe(0x06054b50);
  expect(zip.readUInt16LE(offset + 8)).toBe(entries.length);
  return entries;
}

test("a ZIP round-trips its entries back to the original bytes", () => {
  const ndjson =
    `{"action":"employee.create","entity":"Employee"}\n` +
    `{"action":"user.changeRole","entity":"User"}\n`;
  const zip = createZip([
    { name: "audit-log.ndjson", data: Buffer.from(ndjson, "utf-8") },
  ]);
  const entries = readZip(zip);
  expect(entries).toHaveLength(1);
  expect(entries[0].name).toBe("audit-log.ndjson");
  expect(entries[0].data.toString("utf-8")).toBe(ndjson);
});

test("an empty audit log still produces a valid ZIP with an empty entry", () => {
  const zip = createZip([
    { name: "audit-log.ndjson", data: Buffer.from("", "utf-8") },
  ]);
  const entries = readZip(zip);
  expect(entries).toHaveLength(1);
  expect(entries[0].data.toString("utf-8")).toBe("");
});

test("the CRC32 matches the known check value", () => {
  expect(crc32(Buffer.from("123456789", "utf-8"))).toBe(0xcbf43926);
});
