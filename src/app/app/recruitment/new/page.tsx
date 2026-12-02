import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { requirePermission } from "@/lib/auth-helpers";
import { enterTenantContext } from "@/lib/tenant-context";
import PostingForm from "../PostingForm";

export default async function Page() {
  const { userId, companyId } = await requirePermission("recruitment.postings.create");
  enterTenantContext({ userId, companyId });
  const t = await getTranslations("recruitment");
  return (
    <div>
      <Link
        href="/app/recruitment"
        className="text-sm text-muted hover:text-foreground motion-safe:transition-colors"
      >
        ← {t("back")}
      </Link>
      <h1 className="mt-4 text-2xl font-bold">{t("newPosting")}</h1>
      <PostingForm
        mode="create"
        initialValues={{
          title: "",
          description: "",
          responsibilities: "",
          requirements: "",
          salaryMin: "",
          salaryMax: "",
          closesAt: "",
          status: "DRAFT",
        }}
        cancelHref="/app/recruitment"
      />
    </div>
  );
}
