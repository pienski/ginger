import { adminRoute, deleteFamily, renameFamily } from "@/lib/admin";

type Context = { params: Promise<{ id: string }> };

export function PATCH(request: Request, { params }: Context) {
  return adminRoute(async () => renameFamily((await params).id, (await request.json()).name));
}

export function DELETE(_request: Request, { params }: Context) {
  return adminRoute(async () => deleteFamily((await params).id));
}
