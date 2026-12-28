import { adminRoute, revokeInvitation } from "@/lib/admin";

export function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRoute(async () => revokeInvitation((await params).id));
}
