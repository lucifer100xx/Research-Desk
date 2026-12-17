import type { Metadata } from "next";
import { requireProfile, getUser } from "@/server/session";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/ui/misc";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DeleteAccountButton, NotificationPrefs, PasswordForm, PreferencesForm, ProfileForm, SignOutOthersButton } from "@/components/settings/account-forms";
import { MfaPanel } from "@/components/settings/mfa-panel";

export const metadata: Metadata = { title: "Account settings" };

export default async function AccountSettingsPage() {
  const profile = await requireProfile();
  const user = await getUser();
  const supabase = await createClient();
  const { count: owned } = await supabase.from("workspaces").select("id", { count: "exact", head: true }).eq("owner_id", profile.id);

  const providers = new Set((user?.identities ?? []).map((i) => i.provider));
  const hasPassword = providers.has("email") || providers.size === 0;
  const prefs = (profile.notification_prefs && typeof profile.notification_prefs === "object" && !Array.isArray(profile.notification_prefs)
    ? profile.notification_prefs
    : {}) as Record<string, boolean>;

  return (
    <main id="main" className="mx-auto w-full max-w-3xl px-4 pb-24 pt-6 sm:px-6">
      <PageHeader title="Account settings" description={<>Signed in as <span className="text-ink">{profile.email}</span></>} />
      <div className="space-y-6">
        <Card>
          <CardHeader title="Profile" description="Your name and affiliation appear to teammates and on exported reports you author." />
          <CardBody>
            <ProfileForm
              initial={{
                full_name: profile.full_name,
                institution: profile.institution ?? "",
                department: profile.department ?? "",
                research_interests: profile.research_interests.join(", "),
                bio: profile.bio ?? "",
              }}
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Appearance and language" />
          <CardBody>
            <PreferencesForm locale={profile.locale} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Notifications" description="Choose what shows up in your notification bell." />
          <CardBody>
            <NotificationPrefs initial={prefs} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Sign-in and security" />
          <CardBody className="space-y-6">
            <section aria-labelledby="pw-h">
              <h4 id="pw-h" className="mb-2 font-sans text-[14px] font-semibold text-heading">Password</h4>
              {hasPassword ? (
                <PasswordForm />
              ) : (
                <p className="text-[13.5px] text-muted">You sign in with {[...providers].map((p) => p[0].toUpperCase() + p.slice(1)).join(" or ")}. Use &ldquo;Forgot password&rdquo; on the sign-in page if you&apos;d like a password as well.</p>
              )}
            </section>
            <section aria-labelledby="mfa-h" className="border-t border-line pt-5">
              <h4 id="mfa-h" className="mb-2 font-sans text-[14px] font-semibold text-heading">Two-factor sign-in</h4>
              <MfaPanel />
            </section>
            <section aria-labelledby="sess-h" className="border-t border-line pt-5">
              <h4 id="sess-h" className="mb-1 font-sans text-[14px] font-semibold text-heading">Sessions</h4>
              <p className="mb-3 text-[13px] text-muted">Signed in on a shared or lost device? End every session except this one.</p>
              <SignOutOthersButton />
            </section>
          </CardBody>
        </Card>

        <Card className="border-danger/30">
          <CardHeader title="Delete account" description="Removes your profile and sign-in. Workspaces you own must be transferred or deleted first." />
          <CardBody>
            <DeleteAccountButton email={profile.email ?? ""} ownsWorkspaces={owned ?? 0} />
          </CardBody>
        </Card>
      </div>
    </main>
  );
}
