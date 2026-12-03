import { Sidebar } from "@/components/admin/sidebar";
import { getAdminSession } from "@/lib/admin-session";
import { redirect } from "next/navigation";

export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const session = getAdminSession();
  if (!session) redirect("/login");

  return <div className="admin-shell"><Sidebar username={session.login} /><main className="admin-main">{children}</main></div>;
}
