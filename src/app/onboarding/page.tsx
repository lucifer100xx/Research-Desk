import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getUser } from "@/server/session";
import { OnboardingFlow } from "./onboarding-flow";

export const metadata: Metadata = { title: "Welcome" };

export default async function OnboardingPage() {
  const user = await getUser();
  if (!user) redirect("/sign-in?next=/onboarding");
  const supabase = await createClient();
  const [{ data: profile }, { data: invitations }] = await Promise.all([
    supabase.from("profiles").select("full_name, institution, department, research_interests, onboarded_at").eq("id", user.id).single(),
    supabase.rpc("my_invitations"),
  ]);
  return (
    <div className="min-h-dvh bg-bg">
      <header className="border-b border-line">
        <div className="mx-auto flex h-14 max-w-3xl items-center px-5">
          <span className="wordmark text-[20px]">ResearchDesk</span>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-10">
        <OnboardingFlow
          profile={{
            full_name: profile?.full_name ?? "",
            institution: profile?.institution ?? "",
            department: profile?.department ?? "",
            research_interests: profile?.research_interests ?? [],
          }}
          invitations={invitations ?? []}
        />
      </main>
    </div>
  );
}
