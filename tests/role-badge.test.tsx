import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import RoleBadge from "../src/components/RoleBadge";

// The users page crashed on every load because RoleBadge was an
// async Server Component imported by Client Components. It must
// render with no server context, so render it the way a Client
// Component renders it.
describe("RoleBadge", () => {
  it("renders the role label without server context", () => {
    const html = renderToString(
      <NextIntlClientProvider
        locale="en"
        messages={{
          roles: {
            owner: "Owner",
            cLevel: "C-Level",
            director: "Director",
            hr: "HR",
            manager: "Manager",
            employee: "Employee",
          },
        }}
      >
        <RoleBadge role="C_LEVEL" />
      </NextIntlClientProvider>,
    );
    expect(html).toContain("C-Level");
  });

  it("renders the Owner label", () => {
    const html = renderToString(
      <NextIntlClientProvider
        locale="en"
        messages={{
          roles: {
            owner: "Owner",
            cLevel: "C-Level",
            director: "Director",
            hr: "HR",
            manager: "Manager",
            employee: "Employee",
          },
        }}
      >
        <RoleBadge role="OWNER" />
      </NextIntlClientProvider>,
    );
    expect(html).toContain("Owner");
  });
});
