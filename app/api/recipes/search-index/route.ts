import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getSearchDocsVersion, loadSearchDocs } from "@/lib/search/docs";

// Raise when the shape of SearchDoc or the text clean-up changes, so browsers drop old copies.
const FORMAT = 2;

// The browser keeps a copy but must ask before using it (no-cache). Usually nothing has
// changed and the answer is an empty 304 that costs one small query.
export async function GET(request: Request) {
  const session = await getServerSession(authOptions);

  if (!session) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  try {
    const { familyId } = session.user;
    // Read before the data, so a change in between only causes one extra download.
    const tag = `${FORMAT}-${await getSearchDocsVersion(familyId)}`;
    const headers = { ETag: `"${tag}"`, "Cache-Control": "private, no-cache" };

    // Compression may turn the tag into a weak one (W/"…"), hence no exact comparison.
    if (request.headers.get("if-none-match")?.includes(`"${tag}"`)) {
      return new NextResponse(null, { status: 304, headers });
    }

    return NextResponse.json(await loadSearchDocs(familyId), { headers });
  } catch (error) {
    console.error("Failed to build the search index:", error);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
