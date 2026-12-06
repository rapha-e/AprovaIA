import { getAuthAndActivePlan } from "@/lib/supabase/active-plan";
import { createClient } from "@/lib/supabase/server";
import type { DiscursiveDrill, SyllabusTopic } from "@/types/database";
import { DiscursivaClient } from "./discursiva-client";

export default async function DiscursivaPage({
  searchParams,
}: {
  searchParams: Promise<{ topicId?: string }>;
}) {
  const { topicId } = await searchParams;
  const { userId, activePlan } = await getAuthAndActivePlan();
  const supabase = await createClient();

  let topics: SyllabusTopic[] = [];
  let drills: DiscursiveDrill[] = [];

  if (supabase && userId && activePlan) {
    const [tRes, dRes] = await Promise.all([
      supabase
        .from("syllabus_topics")
        .select("*")
        .eq("user_id", userId)
        .eq("plan_id", activePlan.id)
        .order("discipline", { ascending: true }),
      supabase
        .from("discursive_drills")
        .select("*")
        .eq("user_id", userId)
        .eq("plan_id", activePlan.id)
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

    topics = (tRes.data ?? []) as SyllabusTopic[];
    drills = (dRes.data ?? []) as DiscursiveDrill[];
  }

  return (
    <DiscursivaClient
      activePlan={activePlan}
      topics={topics}
      drills={drills}
      initialTopicId={topicId}
    />
  );
}
