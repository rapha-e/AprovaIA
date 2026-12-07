import { getAuthAndActivePlan } from "@/lib/supabase/active-plan";
import { createClient } from "@/lib/supabase/server";
import type { BancaHackerReport } from "@/types/database";
import { HackerBancaClient } from "./hacker-banca-client";

export default async function HackerBancaPage() {
  const { userId, activePlan } = await getAuthAndActivePlan();
  const supabase = await createClient();

  let report: BancaHackerReport | null = null;

  if (supabase && userId && activePlan) {
    try {
      const { data } = await supabase
        .from("banca_hacker_reports")
        .select("*")
        .eq("user_id", userId)
        .eq("plan_id", activePlan.id)
        .maybeSingle();

      report = (data as BancaHackerReport) ?? null;
    } catch {
      report = null;
    }
  }

  return (
    <HackerBancaClient activePlan={activePlan} initialReport={report} />
  );
}
