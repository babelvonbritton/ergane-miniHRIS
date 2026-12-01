import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import DatePicker from "../src/components/DatePicker";

// The picker never marked today, so the current day was nowhere
// to find in the calendar. The today cell carries aria-current
// and a gold ring; render it with no browser, the way a server
// render sees it.
function renderPicker(props: {
  defaultValue?: string;
  today?: string;
}): string {
  return renderToString(
    <NextIntlClientProvider locale="en" messages={{}}>
      <DatePicker name="date" {...props} />
    </NextIntlClientProvider>,
  );
}

describe("DatePicker today marker", () => {
  it("marks the today cell in the viewed month", () => {
    const html = renderPicker({
      defaultValue: "2026-12-01",
      today: "2026-12-15",
    });
    const marked = html.match(/aria-current="date"/g) ?? [];
    expect(marked).toHaveLength(1);
    expect(html).toContain('aria-label="2026-12-15"');
    expect(html).toContain("ring-ergane-gold");
  });

  it("marks nothing when today is in another month", () => {
    const html = renderPicker({
      defaultValue: "2026-12-01",
      today: "2027-01-05",
    });
    expect(html).not.toContain('aria-current="date"');
  });
});
