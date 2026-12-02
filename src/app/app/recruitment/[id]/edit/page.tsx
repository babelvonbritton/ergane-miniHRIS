import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireModuleAccess } from "@/lib/auth-helpers";
import { createPrismaClient } from "@/lib/prisma";
import { PrismaJobPostingRepository } from "@/lib/prisma-repositories";
import { closesAtToValue } from "@/lib/recruitment-validation";
import { enterTenantContext } from "@/lib/tenant-context";
import PostingForm from "../../PostingForm";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { userId, companyId } = await requireModuleAccess("RECRUITMENT", "MANAGE");
  enterTenantContext({ userId, companyId });
  const t = await getTranslations("recruitment");
  const client = createPrismaClient();
  const posting = await new PrismaJobPostingRepository(client).findById(
    id,
    companyId,
  );
  if (!posting) notFound();
  return (
    <div>
      <Link
        href={`/app/recruitment/${posting.id}`}
        className="text-sm text-muted hover:text-foreground motion-safe:transition-colors"
      >
        ← {posting.title}
      </Link>
      <h1 className="mt-4 text-2xl font-bold">{t("editPosting")}</h1>
      <PostingForm
        mode="edit"
        postingId={posting.id}
        initialValues={{
          title: posting.title,
          description: posting.description,
          responsibilities: posting.responsibilities ?? "",
          requirements: posting.requirements ?? "",
          salaryMin: posting.salaryMin?.toString() ?? "",
          salaryMax: posting.salaryMax?.toString() ?? "",
          closesAt: closesAtToValue(posting.closesAt),
          status: posting.status,
        }}
        cancelHref={`/app/recruitment/${posting.id}`}
      />
    </div>
  );
}
