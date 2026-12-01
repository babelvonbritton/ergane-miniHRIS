import { getRequestConfig } from "next-intl/server";
import { cookies } from "next/headers";
import en from "../../messages/en.json";
import id from "../../messages/id.json";

type Locale = "en" | "id";

function isLocale(value: string | undefined): value is Locale {
  return value === "en" || value === "id";
}

export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const requested = cookieStore.get("ergane-locale")?.value;
  const locale: Locale = isLocale(requested) ? requested : "en";
  return {
    locale,
    messages: locale === "id" ? id : en,
  };
});
