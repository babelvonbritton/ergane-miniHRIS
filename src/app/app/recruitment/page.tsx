import { getTranslations } from "next-intl/server";
import ModulePlaceholder from "@/components/ModulePlaceholder";

export default async function Page() {
  const t = await getTranslations("nav");
  return <ModulePlaceholder title={t("recruitment")} />;
}
