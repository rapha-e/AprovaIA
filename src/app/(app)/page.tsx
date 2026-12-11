import { getBrazilDateString } from "@/lib/mentor-engine";
import { getAuthAndActivePlan } from "@/lib/supabase/active-plan";
import { createClient } from "@/lib/supabase/server";
import type {
  CourseMapping,
  ErrorNotebookEntry,
  QuestionDrill,
  StudySession,
  SyllabusTopic,
} from "@/types/database";
import { DashboardClient } from "./dashboard-client";

export default async function DashboardPage() {
  const { userId, activePlan } = await getAuthAndActivePlan();
  const supabase = await createClient();

  let topics: SyllabusTopic[] = [];
  let mappings: CourseMapping[] = [];
  let todaySessions: StudySession[] = [];
  let weekSessions: StudySession[] = [];
  let drills: QuestionDrill[] = [];
  let errors: ErrorNotebookEntry[] = [];
  let hasHackerReport = false;

  if (supabase && userId && activePlan) {
    const todayStr = getBrazilDateString();
    const sevenDaysAgo = getBrazilDateString(
      new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
    );

    const [tRes, mRes, sWeekRes, dRes, eRes, hRes] = await Promise.all([
      supabase
        .from("syllabus_topics")
        .select("*")
        .eq("user_id", userId)
        .eq("plan_id", activePlan.id),
      supabase
        .from("course_mappings")
        .select("*")
        .eq("user_id", userId)
        .eq("plan_id", activePlan.id),
      supabase
        .from("study_sessions")
        .select("*")
        .eq("user_id", userId)
        .eq("plan_id", activePlan.id)
        .gte("study_date", sevenDaysAgo),
      supabase
        .from("question_drills")
        .select("*")
        .eq("user_id", userId)
        .eq("plan_id", activePlan.id)
        .order("created_at", { ascending: false })
        .limit(30),
      supabase
        .from("error_notebook")
        .select("*")
        .eq("user_id", userId)
        .eq("plan_id", activePlan.id),
      supabase
        .from("banca_hacker_reports")
        .select("id")
        .eq("user_id", userId)
        .eq("plan_id", activePlan.id)
        .maybeSingle(),
    ]);

    topics = (tRes.data ?? []) as SyllabusTopic[];
    mappings = (mRes.data ?? []) as CourseMapping[];
    weekSessions = (sWeekRes.data ?? []) as StudySession[];
    todaySessions = weekSessions.filter((s) => s.study_date === todayStr);
    drills = (dRes.data ?? []) as QuestionDrill[];
    errors = (eRes.data ?? []) as ErrorNotebookEntry[];
    hasHackerReport = Boolean(hRes.data);
  }

  return (
    <DashboardClient
      activePlan={activePlan}
      topics={topics}
      mappings={mappings}
      todaySessions={todaySessions}
      weekSessions={weekSessions}
      drills={drills}
      errors={errors}
      hasHackerReport={hasHackerReport}
    />
  );
}
