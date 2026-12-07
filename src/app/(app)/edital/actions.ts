"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { buildTopicDedupeKey } from "@/lib/text-utils";
import { sanitizeHttpUrl } from "@/lib/url-utils";
import type {
  MaterialType,
  PriorityLevel,
  SyllabusArea,
  ThermometerStatus,
  TopicStatus,
} from "@/types/database";

const CreateTopicSchema = z.object({
  planId: z.string().uuid(),
  area: z.enum(["ESPECIFICO", "BASICO_JURIDICO"]),
  discipline: z.string().min(2),
  topic: z.string().min(3),
  subtopic: z.string().optional(),
  priority: z.enum(["ALTA", "MEDIA", "BAIXA"]),
  is_cross_domain_bridge: z.boolean(),
});

export async function createManualTopicAction(input: {
  planId: string;
  area: SyllabusArea;
  discipline: string;
  topic: string;
  subtopic?: string;
  priority: PriorityLevel;
  is_cross_domain_bridge: boolean;
}): Promise<{ error?: string }> {
  const parsed = CreateTopicSchema.safeParse(input);
  if (!parsed.success) {
    return { error: "Preencha disciplina e tópico corretamente." };
  }

  const supabase = await createClient();
  if (!supabase) return { error: "Supabase não configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado." };

  const { error } = await supabase.from("syllabus_topics").insert({
    user_id: user.id,
    plan_id: parsed.data.planId,
    area: parsed.data.area,
    discipline: parsed.data.discipline.trim(),
    topic: parsed.data.topic.trim(),
    subtopic: parsed.data.subtopic?.trim() || null,
    priority: parsed.data.priority,
    is_cross_domain_bridge: parsed.data.is_cross_domain_bridge,
    thermometer: "NEUTRO",
    status: "NAO_INICIADO",
  });

  if (error) return { error: error.message };

  revalidatePath("/edital");
  return {};
}

export async function updateTopicAction(
  topicId: string,
  patch: Partial<{
    status: TopicStatus;
    priority: PriorityLevel;
    thermometer: ThermometerStatus;
    is_cross_domain_bridge: boolean;
    notes: string | null;
  }>
): Promise<{ error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Supabase não configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado." };

  const { error } = await supabase
    .from("syllabus_topics")
    .update(patch)
    .eq("id", topicId)
    .eq("user_id", user.id);

  if (error) return { error: error.message };

  revalidatePath("/edital");
  return {};
}

export async function deleteTopicAction(
  topicId: string
): Promise<{ error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Supabase não configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado." };

  const { error } = await supabase
    .from("syllabus_topics")
    .delete()
    .eq("id", topicId)
    .eq("user_id", user.id);

  if (error) return { error: error.message };

  revalidatePath("/edital");
  return {};
}

export async function addCourseMappingAction(input: {
  planId: string;
  topicId: string;
  providerName: string;
  courseTitle: string;
  lessonTitle: string;
  materialType: MaterialType;
  courseUrl?: string;
}): Promise<{ error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Supabase não configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado." };

  const { url: safeUrl, error: urlError } = sanitizeHttpUrl(input.courseUrl);
  if (urlError) return { error: urlError };

  const { error } = await supabase.from("course_mappings").insert({
    user_id: user.id,
    plan_id: input.planId,
    topic_id: input.topicId,
    provider_name: input.providerName.trim() || "Gran Cursos",
    course_title: input.courseTitle.trim() || "Pacote Completo",
    lesson_title: input.lessonTitle.trim(),
    material_type: input.materialType,
    course_url: safeUrl,
    completed: false,
  });

  if (error) return { error: error.message };

  revalidatePath("/edital");
  return {};
}

export async function toggleCourseMappingAction(
  mappingId: string,
  completed: boolean
): Promise<{ error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Supabase não configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado." };

  const { error } = await supabase
    .from("course_mappings")
    .update({ completed })
    .eq("id", mappingId)
    .eq("user_id", user.id);

  if (error) return { error: error.message };

  revalidatePath("/edital");
  return {};
}

export async function deduplicatePlanTopicsAction(
  planId: string
): Promise<{ removedCount?: number; error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Supabase não configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado." };

  const { data: topics } = await supabase
    .from("syllabus_topics")
    .select("id, discipline, topic, created_at")
    .eq("plan_id", planId)
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });

  const list = (topics ?? []) as {
    id: string;
    discipline: string;
    topic: string;
  }[];

  const seen = new Set<string>();
  const duplicateIds: string[] = [];

  for (const t of list) {
    const key = buildTopicDedupeKey(t.discipline, t.topic);

    if (seen.has(key)) {
      duplicateIds.push(t.id);
    } else {
      seen.add(key);
    }
  }

  if (duplicateIds.length === 0) {
    return { removedCount: 0 };
  }

  const { error } = await supabase
    .from("syllabus_topics")
    .delete()
    .in("id", duplicateIds)
    .eq("user_id", user.id);

  if (error) return { error: error.message };

  revalidatePath("/");
  revalidatePath("/edital");
  revalidatePath("/bateria");
  return { removedCount: duplicateIds.length };
}
