import { getServerSession } from "next-auth";
import { notFound, redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { listFamilies, listInvitations, listUsers } from "@/lib/admin";
import { AdminClient } from "./AdminClient";

export const metadata = {
  title: "Admin",
};

export default async function AdminPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");
  if (!session.user.isAdmin) notFound();

  const [invitations, users, families] = await Promise.all([
    listInvitations(),
    listUsers(),
    listFamilies(),
  ]);

  return (
    <AdminClient
      currentUserId={session.user.id}
      invitations={invitations}
      users={users}
      families={families}
    />
  );
}
