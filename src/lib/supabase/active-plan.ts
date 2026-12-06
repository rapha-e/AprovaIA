import { createClient } from "@/lib/supabase/server";
import type { StudyPlan } from "@/types/database";

export async function getAuthAndActivePlan(): Promise<{
  userId: string | null;
  activePlan: StudyPlan | null;
  allPlans: StudyPlan[];
}> {
  try {
    const supabase = await createClient();
    if (!supabase) {
      return { userId: null, activePlan: null, allPlans: [] };
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { userId: null, activePlan: null, allPlans: [] };
    }

    const { data: plans } = await supabase
      .from("study_plans")
      .select("*")
      .eq("user_id", user.id)
      .order("is_active", { ascending: false })
      .order("updated_at", { ascending: false });

    const allPlans = (plans ?? []) as StudyPlan[];
    const activePlan = allPlans.find((p) => p.is_active) ?? allPlans[0] ?? null;

    return {
      userId: user.id,
      activePlan,
      allPlans,
    };
  } catch (error) {
    console.error("[AprovaIA] Erro em getAuthAndActivePlan:", error);
    return { userId: null, activePlan: null, allPlans: [] };
  }
}
