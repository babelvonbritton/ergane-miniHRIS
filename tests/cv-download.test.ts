import { test, expect } from "vitest";
import {
  authorizeCvDownload,
  cvDownloadFilename,
} from "../src/lib/cv-download";

test("anyone who may view recruitment may download a stored CV", () => {
  const applicant = { cvKey: "cvs/posting-1/a.pdf" };
  expect(authorizeCvDownload("VIEW", applicant)).toEqual({ ok: true });
  expect(authorizeCvDownload("MANAGE", applicant)).toEqual({ ok: true });
});

test("no recruitment access means no CV download", () => {
  expect(authorizeCvDownload("NONE", { cvKey: "cvs/posting-1/a.pdf" })).toEqual({
    ok: false,
    error: "forbidden",
  });
});

test("a missing applicant or a missing CV is refused", () => {
  expect(authorizeCvDownload("VIEW", null)).toEqual({
    ok: false,
    error: "notFound",
  });
  expect(authorizeCvDownload("VIEW", { cvKey: null })).toEqual({
    ok: false,
    error: "noCv",
  });
});

test("the download filename is built from the applicant's name, safely", () => {
  expect(cvDownloadFilename("Siti Rahma")).toBe("CV-Siti-Rahma.pdf");
  expect(cvDownloadFilename("Ana María O'Brien")).toBe("CV-Ana-Mar-a-O-Brien.pdf");
  expect(cvDownloadFilename("")).toBe("CV-applicant.pdf");
});
