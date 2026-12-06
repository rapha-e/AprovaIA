import { getExecutionMode } from "@/lib/ai-router";
import { getAuthAndActivePlan } from "@/lib/supabase/active-plan";
import { OnboardingWizard } from "./onboarding-wizard";

export default async function OnboardingPage() {
  const { activePlan, allPlans } = await getAuthAndActivePlan();
  const aiMode = getExecutionMode();

  return (
    <OnboardingWizard
      initialActivePlan={activePlan}
      allPlans={allPlans}
      aiMode={aiMode}
    />
  );
}
