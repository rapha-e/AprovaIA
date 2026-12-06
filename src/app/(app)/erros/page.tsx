import { getAuthAndActivePlan } from "@/lib/supabase/active-plan";
import { createClient } from "@/lib/supabase/server";
import type { ErrorNotebookEntry, SyllabusTopic } from "@/types/database";
import { ErrosClient } from "./erros-client";

export default async function ErrosPage() {
  const { userId, activePlan } = await getAuthAndActivePlan();
  const supabase = await createClient();

  let entries: ErrorNotebookEntry[] = [];
  let topics: SyllabusTopic[] = [];

  if (supabase && userId && activePlan) {
    const [errRes, topRes] = await Promise.all([
      supabase
        .from("error_notebook")
        .select("*")
        .eq("user_id", userId)
        .eq("plan_id", activePlan.id)
        .order("outcome_type", { ascending: true })
        .order("next_review_at", { ascending: true }),
      supabase
        .from("syllabus_topics")
        .select("*")
        .eq("user_id", userId)
        .eq("plan_id", activePlan.id)
        .order("discipline", { ascending: true }),
    ]);

    entries = (errRes.data ?? []) as ErrorNotebookEntry[];
    topics = (topRes.data ?? []) as SyllabusTopic[];
  }

  return (
    <ErrosClient activePlan={activePlan} entries={entries} topics={topics} />
  );
}
