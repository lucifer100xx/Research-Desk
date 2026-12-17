import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/server/session";

// Issues a short-lived signed URL for a file the caller can read (RLS on both the row and the object).
export async function GET(request: NextRequest, ctx: { params: Promise<{ fileId: string }> }) {
  const { fileId } = await ctx.params;
  if (!isUuid(fileId)) return new NextResponse("Not found", { status: 404 });
  const supabase = await createClient();
  const { data: file } = await supabase.from("resource_files").select("storage_path, file_name").eq("id", fileId).maybeSingle();
  if (!file) return new NextResponse("Not found", { status: 404 });
  const download = request.nextUrl.searchParams.get("download") === "1";
  const { data, error } = await supabase.storage
    .from("resource-files")
    .createSignedUrl(file.storage_path, 120, download ? { download: file.file_name } : undefined);
  if (error || !data) return new NextResponse("Not found", { status: 404 });
  if (request.nextUrl.searchParams.get("json") === "1") {
    return NextResponse.json({ url: data.signedUrl, name: file.file_name }, { headers: { "Cache-Control": "private, no-store" } });
  }
  return NextResponse.redirect(data.signedUrl);
}
