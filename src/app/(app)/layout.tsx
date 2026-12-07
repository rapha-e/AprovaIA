import { AppShell } from "@/components/app-shell";
import { getAuthAndActivePlan } from "@/lib/supabase/active-plan";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export default async function ProtectedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabaseReady = isSupabaseConfigured();
  let userEmail: string | null = null;

  if (supabaseReady) {
    const auth = await getAuthAndActivePlan();
    userEmail = auth.userEmail;
  }

  return (
    <AppShell supabaseReady={supabaseReady} userEmail={userEmail}>
      {children}
    </AppShell>
  );
}
