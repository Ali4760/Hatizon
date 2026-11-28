import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { adminCookieName, demoAdminAvailable, ownerLoginAvailable, readAdminSession } from "@/lib/admin-auth";
import { Manager } from "./manager";
import { ManagerLogin } from "./manager-login";
import "./manager.css";

export const metadata: Metadata = {
  title: "Store manager",
  robots: { index: false, follow: false },
};

export default async function ManagePage() {
  const headerStore = await headers();
  const cookieStore = await cookies();
  const host = headerStore.get("host") || "localhost";
  const hostname = host.startsWith("[::1]") ? "[::1]" : host.split(":")[0];
  const session = readAdminSession(cookieStore.get(adminCookieName)?.value, hostname);

  if (!session) {
    return <ManagerLogin demo={demoAdminAvailable(hostname)} configured={ownerLoginAvailable()}
      requiresCode={Boolean(process.env.HAZITON_ADMIN_TOTP_SECRET)} />;
  }
  return <Manager demo={session.demo} />;
}
