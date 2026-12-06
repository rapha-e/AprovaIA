"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function saveDiscursiveDraftAction(input: {
  drillId: string;
  userResponse: string;
  lineCount: number;
  durationSeconds: number;
  selfScore?: number | null;
}): Promise<{ error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Supabase não configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado." };

  const { error } = await supabase
    .from("discursive_drills")
    .update({
      user_response: input.userResponse,
      line_count: input.lineCount,
      duration_seconds: input.durationSeconds,
      self_score: input.selfScore ?? null,
    })
    .eq("id", input.drillId)
    .eq("user_id", user.id);

  if (error) return { error: error.message };

  revalidatePath("/discursiva");
  return {};
}

export async function deleteDiscursiveAction(
  drillId: string
): Promise<{ error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Supabase não configurado." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Não autenticado." };

  const { error } = await supabase
    .from("discursive_drills")
    .delete()
    .eq("id", drillId)
    .eq("user_id", user.id);

  if (error) return { error: error.message };

  revalidatePath("/discursiva");
  return {};
}
