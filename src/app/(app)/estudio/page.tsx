import { getAuthAndActivePlan } from "@/lib/supabase/active-plan";
import { createClient } from "@/lib/supabase/server";
import type { StudyArtifact, SyllabusTopic } from "@/types/database";
import { EstudioClient } from "./estudio-client";

export default async function EstudioPage() {
  const { userId, activePlan } = await getAuthAndActivePlan();
  const supabase = await createClient();

  let topics: SyllabusTopic[] = [];
  let artifacts: StudyArtifact[] = [];

  if (supabase && userId && activePlan) {
    const [tRes, aRes] = await Promise.all([
      supabase
        .from("syllabus_topics")
        .select("*")
        .eq("user_id", userId)
        .eq("plan_id", activePlan.id)
        .order("discipline", { ascending: true }),
      supabase
        .from("study_artifacts")
        .select("*")
        .eq("user_id", userId)
        .eq("plan_id", activePlan.id),
    ]);

    topics = (tRes.data ?? []) as SyllabusTopic[];
    artifacts = (aRes.data ?? []) as StudyArtifact[];
  }

  return (
    <EstudioClient
      activePlan={activePlan}
      topics={topics}
      initialArtifacts={artifacts}
    />
  );
}
