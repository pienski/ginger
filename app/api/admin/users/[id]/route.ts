import { AccountError } from "@/lib/accounts";
import { adminRoute, deleteUser } from "@/lib/admin";

export function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRoute(async (adminId) => {
    const { id } = await params;
    if (id === adminId) throw new AccountError("You can't remove yourself");
    await deleteUser(id);
  });
}
