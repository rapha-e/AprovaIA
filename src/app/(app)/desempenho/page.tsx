import { getAuthAndActivePlan } from "@/lib/supabase/active-plan";
import { createClient } from "@/lib/supabase/server";
import type {
  AiUsageLog,
  CourseMapping,
  ErrorNotebookEntry,
  QuestionDrill,
  StudySession,
  SyllabusTopic,
} from "@/types/database";
import { DesempenhoClient } from "./desempenho-client";

export default async function DesempenhoPage() {
  const { userId, activePlan } = await getAuthAndActivePlan();
  const supabase = await createClient();

  let topics: SyllabusTopic[] = [];
  let drills: QuestionDrill[] = [];
  let sessions7d: StudySession[] = [];
  let errors: ErrorNotebookEntry[] = [];
  let aiLogs: AiUsageLog[] = [];
  let courseLessons: CourseMapping[] = [];

  if (supabase && userId && activePlan) {
    const sevenDaysAgo = new Date(
      Date.now() - 7 * 24 * 60 * 60 * 1000
    )
      .toISOString()
      .slice(0, 10);

    const [tRes, dRes, sRes, eRes, lRes, cRes] = await Promise.all([
      supabase
        .from("syllabus_topics")
        .select("*")
        .eq("user_id", userId)
        .eq("plan_id", activePlan.id),
      supabase
        .from("question_drills")
        .select("*")
        .eq("user_id", userId)
        .eq("plan_id", activePlan.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("study_sessions")
        .select("*")
        .eq("user_id", userId)
        .eq("plan_id", activePlan.id)
        .gte("study_date", sevenDaysAgo),
      supabase
        .from("error_notebook")
        .select("*")
        .eq("user_id", userId)
        .eq("plan_id", activePlan.id),
      supabase
        .from("ai_usage_logs")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("course_mappings")
        .select("*")
        .eq("user_id", userId)
        .eq("plan_id", activePlan.id),
    ]);

    topics = (tRes.data ?? []) as SyllabusTopic[];
    drills = (dRes.data ?? []) as QuestionDrill[];
    sessions7d = (sRes.data ?? []) as StudySession[];
    errors = (eRes.data ?? []) as ErrorNotebookEntry[];
    aiLogs = (lRes.data ?? []) as AiUsageLog[];
    courseLessons = (cRes.data ?? []) as CourseMapping[];
  }

  return (
    <DesempenhoClient
      activePlan={activePlan}
      topics={topics}
      drills={drills}
      sessions7d={sessions7d}
      errors={errors}
      aiLogs={aiLogs}
      courseLessons={courseLessons}
    />
  );
}
