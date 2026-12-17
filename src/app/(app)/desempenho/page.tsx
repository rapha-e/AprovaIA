import { getBrazilDateString } from "@/lib/mentor-engine";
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
  let sessions90d: StudySession[] = [];
  let errors: ErrorNotebookEntry[] = [];
  let aiLogs: AiUsageLog[] = [];
  let courseLessons: CourseMapping[] = [];

  if (supabase && userId && activePlan) {
    const sevenDaysAgo = getBrazilDateString(
      new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
    );
    const ninetyDaysAgo = getBrazilDateString(
      new Date(Date.now() - 90 * 24 * 60 * 60 * 1000)
    );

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
        .gte("study_date", ninetyDaysAgo),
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
    sessions90d = (sRes.data ?? []) as StudySession[];
    sessions7d = sessions90d.filter((s) => s.study_date >= sevenDaysAgo);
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
      sessions90d={sessions90d}
      errors={errors}
      aiLogs={aiLogs}
      courseLessons={courseLessons}
    />
  );
}
