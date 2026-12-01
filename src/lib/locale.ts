"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";

export async function setLocale(locale: "en" | "id"): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set("ergane-locale", locale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  revalidatePath("/");
}
