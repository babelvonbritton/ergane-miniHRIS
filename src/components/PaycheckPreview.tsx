"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { jsPDF } from "jspdf";
import type { PaycheckDocument } from "@/lib/paycheck";

// Renders a paycheck document into a PDF: company name as the
// header, then the employee, period, and the same sections the
// payslip detail page shows. Plain Helvetica text, one column,
// new page when the content runs out of room.
function renderPaycheckPdf(doc: PaycheckDocument): Blob {
  const pdf = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const margin = 48;
  const right = pageWidth - margin;
  let y = 64;

  const newPageIfNeeded = () => {
    if (y > 760) {
      pdf.addPage();
      y = 64;
    }
  };

  pdf.setTextColor(11, 34, 57);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(16);
  pdf.text(doc.companyName, margin, y);
  y += 8;
  pdf.setDrawColor(192, 160, 98);
  pdf.setLineWidth(1.5);
  pdf.line(margin, y, right, y);
  y += 28;

  pdf.setFontSize(13);
  pdf.text(doc.title, margin, y);
  y += 20;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(11);
  pdf.setTextColor(60, 60, 60);
  pdf.text(doc.periodLabel, margin, y);
  y += 18;
  pdf.text(doc.employeeLine, margin, y);
  y += 30;

  for (const section of doc.sections) {
    newPageIfNeeded();
    pdf.setTextColor(11, 34, 57);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    pdf.text(section.title, margin, y);
    y += 18;
    for (const line of section.lines) {
      newPageIfNeeded();
      pdf.setFont("helvetica", line.strong ? "bold" : "normal");
      pdf.setFontSize(10);
      pdf.setTextColor(30, 30, 30);
      pdf.text(line.label, margin, y);
      pdf.text(line.value, right, y, { align: "right" });
      y += 16;
    }
    y += 12;
  }
  return pdf.output("blob");
}

// "Preview paycheck": generates the PDF on click and shows it in a
// native modal dialog with an embedded viewer and an explicit
// Download button. Preview first, download second — opening the
// preview never downloads anything.
export default function PaycheckPreview({
  document,
}: {
  document: PaycheckDocument;
}) {
  const t = useTranslations("payroll");
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [url, setUrl] = useState<string | null>(null);

  // The blob URL lives only while the preview is open; revoking
  // it on close (and on unmount) frees the generated PDF.
  useEffect(() => {
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [url]);

  function openPreview() {
    const blob = renderPaycheckPdf(document);
    setUrl(URL.createObjectURL(blob));
    dialogRef.current?.showModal();
  }

  function closePreview() {
    dialogRef.current?.close();
  }

  function handleClose() {
    if (url) {
      URL.revokeObjectURL(url);
      setUrl(null);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={openPreview}
        className="rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
      >
        {t("previewPaycheck")}
      </button>
      <dialog
        ref={dialogRef}
        onClose={handleClose}
        aria-labelledby={titleId}
        className="max-h-[90vh] w-full max-w-3xl rounded-2xl bg-surface p-0 text-foreground backdrop:bg-black/50"
      >
        <div className="flex max-h-[90vh] flex-col">
          <div className="flex items-start justify-between gap-3 border-b border-border p-5">
            <h2 id={titleId} className="text-lg font-semibold">
              {t("paycheck")}
            </h2>
            <button
              type="button"
              onClick={closePreview}
              aria-label={t("closePreview")}
              className="rounded-full border border-border px-3 py-1 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
            >
              ✕
            </button>
          </div>
          {url && (
            <iframe
              title={t("paycheckPreview")}
              src={url}
              className="min-h-[50vh] w-full flex-1"
            />
          )}
          <div className="flex flex-wrap justify-end gap-2 border-t border-border p-5">
            <button
              type="button"
              onClick={closePreview}
              className="rounded-full border border-border px-4 py-2 text-sm hover:bg-border/50 motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-95"
            >
              {t("closePreview")}
            </button>
            {url && (
              <a
                href={url}
                download={document.fileName}
                className="rounded-full bg-button-primary px-4 py-2 text-sm font-medium text-button-primary-text hover:bg-button-primary-hover motion-safe:transition-all motion-safe:duration-150 motion-safe:active:scale-[0.97]"
              >
                {t("downloadPaycheck")}
              </a>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}
