import { getExecutionMode } from "@/lib/ai-router";
import { getAuthAndActivePlan } from "@/lib/supabase/active-plan";
import { createClient } from "@/lib/supabase/server";
import type {
  BancaDnaProfile,
  PastExamQuestion,
  SyllabusTopic,
} from "@/types/database";
import { CorpusClient } from "./corpus-client";

export default async function CorpusPage() {
  const { userId, activePlan } = await getAuthAndActivePlan();
  const supabase = await createClient();
  const aiMode = getExecutionMode();

  let questions: PastExamQuestion[] = [];
  let dnaProfiles: BancaDnaProfile[] = [];
  let topics: SyllabusTopic[] = [];

  if (supabase && userId && activePlan) {
    const [qRes, dnaRes, tRes] = await Promise.all([
      supabase
        .from("past_exam_questions")
        .select("*")
        .eq("user_id", userId)
        .eq("plan_id", activePlan.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("banca_dna_profiles")
        .select("*")
        .eq("user_id", userId)
        .eq("plan_id", activePlan.id)
        .order("discipline", { ascending: true }),
      supabase
        .from("syllabus_topics")
        .select("*")
        .eq("user_id", userId)
        .eq("plan_id", activePlan.id)
        .order("discipline", { ascending: true }),
    ]);

    questions = (qRes.data ?? []) as PastExamQuestion[];
    dnaProfiles = (dnaRes.data ?? []) as BancaDnaProfile[];
    topics = (tRes.data ?? []) as SyllabusTopic[];
  }

  return (
    <CorpusClient
      activePlan={activePlan}
      questions={questions}
      dnaProfiles={dnaProfiles}
      topics={topics}
      aiMode={aiMode}
    />
  );
}
