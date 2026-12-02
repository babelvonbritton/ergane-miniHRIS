import { connection } from "next/server";
import { redirect } from "next/navigation";
import { auth } from "@/auth";

export default async function HomePage() {
  // Rendered on demand: auth() generates a random value while
  // checking the session, which cannot be prerendered.
  await connection();
  const session = await auth();
  redirect(session ? "/app" : "/login");
}
