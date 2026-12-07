import { getAuthAndActivePlan } from "@/lib/supabase/active-plan";
import { createClient } from "@/lib/supabase/server";
import type {
  CourseMapping,
  ErrorNotebookEntry,
  StudySession,
  SyllabusTopic,
} from "@/types/database";
import { TodayClient } from "../today-client";

export default async function HojePage() {
  const { userId, activePlan } = await getAuthAndActivePlan();
  const supabase = await createClient();

  let topics: SyllabusTopic[] = [];
  let mappings: CourseMapping[] = [];
  let todaySessions: StudySession[] = [];
  let dueErrors: ErrorNotebookEntry[] = [];

  if (supabase && userId && activePlan) {
    const todayStr = new Date().toISOString().slice(0, 10);
    const nowIso = new Date().toISOString();

    const [topicsRes, mappingsRes, sessionsRes, errorsRes] = await Promise.all([
      supabase
        .from("syllabus_topics")
        .select("*")
        .eq("user_id", userId)
        .eq("plan_id", activePlan.id)
        .order("discipline", { ascending: true }),
      supabase
        .from("course_mappings")
        .select("*")
        .eq("user_id", userId)
        .eq("plan_id", activePlan.id)
        .order("sort_order", { ascending: true }),
      supabase
        .from("study_sessions")
        .select("*")
        .eq("user_id", userId)
        .eq("plan_id", activePlan.id)
        .eq("study_date", todayStr)
        .order("created_at", { ascending: false }),
      supabase
        .from("error_notebook")
        .select("*")
        .eq("user_id", userId)
        .eq("plan_id", activePlan.id)
        .neq("review_stage", "ARCHIVED")
        .lte("next_review_at", nowIso)
        .order("outcome_type", { ascending: true })
        .order("next_review_at", { ascending: true })
        .limit(12),
    ]);

    topics = (topicsRes.data ?? []) as SyllabusTopic[];
    mappings = (mappingsRes.data ?? []) as CourseMapping[];
    todaySessions = (sessionsRes.data ?? []) as StudySession[];
    dueErrors = (errorsRes.data ?? []) as ErrorNotebookEntry[];
  }

  return (
    <TodayClient
      activePlan={activePlan}
      topics={topics}
      mappings={mappings}
      todaySessions={todaySessions}
      dueErrors={dueErrors}
    />
  );
}
