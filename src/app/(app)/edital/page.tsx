import { createClient } from "@/lib/supabase/server";
import { getAuthAndActivePlan } from "@/lib/supabase/active-plan";
import type { CourseMapping, SyllabusTopic } from "@/types/database";
import { EditalClient } from "./edital-client";

export default async function EditalPage() {
  const { userId, activePlan } = await getAuthAndActivePlan();
  const supabase = await createClient();

  let topics: SyllabusTopic[] = [];
  let mappings: CourseMapping[] = [];

  if (supabase && userId && activePlan) {
    const [topicsRes, mappingsRes] = await Promise.all([
      supabase
        .from("syllabus_topics")
        .select("*")
        .eq("user_id", userId)
        .eq("plan_id", activePlan.id)
        .order("discipline", { ascending: true })
        .order("priority", { ascending: true }),
      supabase
        .from("course_mappings")
        .select("*")
        .eq("user_id", userId)
        .eq("plan_id", activePlan.id)
        .order("created_at", { ascending: true }),
    ]);

    topics = (topicsRes.data ?? []) as SyllabusTopic[];
    mappings = (mappingsRes.data ?? []) as CourseMapping[];
  }

  return (
    <EditalClient
      activePlan={activePlan}
      topics={topics}
      mappings={mappings}
    />
  );
}
