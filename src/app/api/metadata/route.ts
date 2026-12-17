import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { normalizeDoi } from "@/lib/normalize";
import { fromCrossref, fromOpenAlex } from "@/lib/metadata";

// Looks up bibliographic metadata for a DOI. Crossref first, OpenAlex as fallback.
// Results are suggestions: the person adding the resource can correct every field.
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const doi = normalizeDoi(request.nextUrl.searchParams.get("doi"));
  if (!doi) return NextResponse.json({ error: "That doesn't look like a DOI (they start with 10.)" }, { status: 400 });

  const contact = process.env.METADATA_CONTACT_EMAIL;
  const ua = `ResearchDesk/0.1 (https://github.com/researchdesk${contact ? `; mailto:${contact}` : ""})`;
  const enc = encodeURIComponent(doi);

  try {
    const res = await fetch(`https://api.crossref.org/works/${enc}`, {
      headers: { "User-Agent": ua, Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
      next: { revalidate: 86400 },
    });
    if (res.ok) {
      const meta = fromCrossref(await res.json());
      if (meta) return NextResponse.json({ metadata: meta });
    }
  } catch {
    // fall through to OpenAlex
  }
  try {
    const res = await fetch(`https://api.openalex.org/works/doi:${enc}${contact ? `?mailto=${encodeURIComponent(contact)}` : ""}`, {
      headers: { "User-Agent": ua, Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
      next: { revalidate: 86400 },
    });
    if (res.ok) {
      const meta = fromOpenAlex(await res.json());
      if (meta) return NextResponse.json({ metadata: meta });
    }
  } catch {
    // both failed
  }
  return NextResponse.json({ error: "We couldn't find metadata for that DOI. You can enter the details by hand." }, { status: 404 });
}
