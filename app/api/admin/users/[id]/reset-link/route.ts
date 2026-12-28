import { adminRoute, createResetLink } from "@/lib/admin";

export function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRoute(async () => createResetLink((await params).id));
}
