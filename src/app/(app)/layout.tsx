import { AppShell } from "@/components/app-shell";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function ProtectedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabaseReady = isSupabaseConfigured();
  let userEmail: string | null = null;

  if (supabaseReady) {
    try {
      const supabase = await createClient();
      if (supabase) {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        userEmail = user?.email ?? null;
      }
    } catch (error) {
      console.error("[AprovaIA Layout] Erro ao obter usuário:", error);
    }
  }

  return (
    <AppShell supabaseReady={supabaseReady} userEmail={userEmail}>
      {children}
    </AppShell>
  );
}
