import { adminRoute, endSessions } from "@/lib/admin";

// Logs the user out on all devices.
export function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRoute(async () => endSessions((await params).id));
}
