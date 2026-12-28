import { adminRoute, createFamily } from "@/lib/admin";

export function POST(request: Request) {
  return adminRoute(async () => createFamily((await request.json()).name));
}
