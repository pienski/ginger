import { adminRoute, createInvitation } from "@/lib/admin";

export function POST(request: Request) {
  return adminRoute(async () => {
    const { familyId, label } = await request.json();
    return createInvitation(familyId, label);
  });
}
