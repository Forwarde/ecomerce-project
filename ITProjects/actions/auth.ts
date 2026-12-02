"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN_SESSION_COOKIE } from "@/lib/admin-session";

export async function logout(): Promise<void> {
  cookies().set(ADMIN_SESSION_COOKIE, "", {
    expires: new Date(0),
    maxAge: 0,
    path: "/",
  });
  redirect("/login");
}
