import { randomUUID } from "node:crypto";
import { getTranslations } from "next-intl/server";
import CompanyCreateForm from "@/components/CompanyCreateForm";
import { requireOwnerAnywhere } from "@/lib/auth-helpers";
import { enterTenantContext } from "@/lib/tenant-context";

// Creating a company is a platform-level act, not a setting of
// the current company, so it lives under /app/companies rather
// than /app/settings. Only a user who holds OWNER in at least
// one company may open it; everyone else goes back to the
// dashboard.
export default async function NewCompanyPage() {
  const { userId, companyId } = await requireOwnerAnywhere();
  enterTenantContext({ userId, companyId });
  const t = await getTranslations("companies");
  return (
    <div>
      <h1 className="text-2xl font-semibold">{t("createTitle")}</h1>
      <CompanyCreateForm
        token={randomUUID()}
        initialValues={{ name: "", timezone: "", employeeCodePrefix: "EMP" }}
      />
    </div>
  );
}
