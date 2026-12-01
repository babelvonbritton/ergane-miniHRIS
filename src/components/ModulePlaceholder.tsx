import { getTranslations } from "next-intl/server";

export default async function ModulePlaceholder({
  title,
}: {
  title: string;
}) {
  const t = await getTranslations("placeholder");
  return (
    <div>
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-4 text-muted">{t("empty")}</p>
    </div>
  );
}
