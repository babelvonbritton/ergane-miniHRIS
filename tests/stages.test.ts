// Every built-in stage maps to exactly one label key; an
// unknown name returns null so the caller renders it raw.
import { describe, expect, it } from "vitest";
import { stageLabelKey } from "../src/lib/stages";

describe("stageLabelKey", () => {
  it("labels every built-in stage", () => {
    expect(stageLabelKey("Applied")).toBe("applied");
    expect(stageLabelKey("Screening")).toBe("screening");
    expect(stageLabelKey("Interview")).toBe("interview");
    expect(stageLabelKey("Hired")).toBe("hired");
  });

  it("returns null for an unknown stage, so the caller renders the raw name", () => {
    expect(stageLabelKey("Final Review")).toBeNull();
  });
});
