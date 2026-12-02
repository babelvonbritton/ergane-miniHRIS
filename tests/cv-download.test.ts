import { test, expect } from "vitest";
import {
  authorizeCvDownload,
  cvDownloadFilename,
} from "../src/lib/cv-download";

test("anyone who holds the CV download permission may download a stored CV", () => {
  const applicant = { cvKey: "cvs/posting-1/a.pdf" };
  expect(authorizeCvDownload(true, applicant)).toEqual({ ok: true });
});

test("without the permission there is no CV download", () => {
  expect(authorizeCvDownload(false, { cvKey: "cvs/posting-1/a.pdf" })).toEqual({
    ok: false,
    error: "forbidden",
  });
});

test("a missing applicant or a missing CV is refused", () => {
  expect(authorizeCvDownload(true, null)).toEqual({
    ok: false,
    error: "notFound",
  });
  expect(authorizeCvDownload(true, { cvKey: null })).toEqual({
    ok: false,
    error: "noCv",
  });
});

test("the download filename is built from the applicant's name, safely", () => {
  expect(cvDownloadFilename("Siti Rahma")).toBe("CV-Siti-Rahma.pdf");
  expect(cvDownloadFilename("Ana María O'Brien")).toBe("CV-Ana-Mar-a-O-Brien.pdf");
  expect(cvDownloadFilename("")).toBe("CV-applicant.pdf");
});
