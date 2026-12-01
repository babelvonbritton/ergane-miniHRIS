import { test, expect } from "vitest";
import {
  authorizeCvDownload,
  cvDownloadFilename,
} from "../src/lib/cv-download";

test("managers and HR may download a stored CV", () => {
  const applicant = { cvKey: "cvs/posting-1/a.pdf" };
  expect(authorizeCvDownload("MANAGER", applicant)).toEqual({ ok: true });
  expect(authorizeCvDownload("HR", applicant)).toEqual({ ok: true });
  expect(authorizeCvDownload("C_LEVEL", applicant)).toEqual({ ok: true });
  expect(authorizeCvDownload("DIRECTOR", applicant)).toEqual({ ok: true });
});

test("an employee may not download any CV", () => {
  expect(
    authorizeCvDownload("EMPLOYEE", { cvKey: "cvs/posting-1/a.pdf" }),
  ).toEqual({ ok: false, error: "forbidden" });
});

test("a missing applicant or a missing CV is refused", () => {
  expect(authorizeCvDownload("MANAGER", null)).toEqual({
    ok: false,
    error: "notFound",
  });
  expect(authorizeCvDownload("MANAGER", { cvKey: null })).toEqual({
    ok: false,
    error: "noCv",
  });
});

test("the download filename is built from the applicant's name, safely", () => {
  expect(cvDownloadFilename("Siti Rahma")).toBe("CV-Siti-Rahma.pdf");
  expect(cvDownloadFilename("Ana María O'Brien")).toBe("CV-Ana-Mar-a-O-Brien.pdf");
  expect(cvDownloadFilename("")).toBe("CV-applicant.pdf");
});
