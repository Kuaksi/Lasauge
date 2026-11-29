import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { AdminClient } from "./AdminClient";

export const metadata = { title: "Admin" };

export default async function AdminPage() {
  const user = await requireUser();
  if (user.role !== "admin") notFound();
  return <AdminClient />;
}
