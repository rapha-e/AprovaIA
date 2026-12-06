import { getExecutionMode } from "@/lib/ai-router";
import { getAuthAndActivePlan } from "@/lib/supabase/active-plan";
import { createClient } from "@/lib/supabase/server";
import type { QuestionDrill, SyllabusTopic } from "@/types/database";
import { BateriaClient } from "./bateria-client";

export default async function BateriaPage({
  searchParams,
}: {
  searchParams: Promise<{ topicId?: string }>;
}) {
  const { topicId } = await searchParams;
  const { userId, activePlan } = await getAuthAndActivePlan();
  const supabase = await createClient();
  const aiMode = getExecutionMode();

  let topics: SyllabusTopic[] = [];
  let recentDrills: QuestionDrill[] = [];

  if (supabase && userId && activePlan) {
    const [tRes, dRes] = await Promise.all([
      supabase
        .from("syllabus_topics")
        .select("*")
        .eq("user_id", userId)
        .eq("plan_id", activePlan.id)
        .order("discipline", { ascending: true }),
      supabase
        .from("question_drills")
        .select("*")
        .eq("user_id", userId)
        .eq("plan_id", activePlan.id)
        .order("created_at", { ascending: false })
        .limit(12),
    ]);

    topics = (tRes.data ?? []) as SyllabusTopic[];
    recentDrills = (dRes.data ?? []) as QuestionDrill[];
  }

  return (
    <BateriaClient
      activePlan={activePlan}
      topics={topics}
      recentDrills={recentDrills}
      initialTopicId={topicId}
      aiMode={aiMode}
    />
  );
}
