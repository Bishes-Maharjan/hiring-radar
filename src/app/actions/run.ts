"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth/guard";
import { assertWritable } from "@/lib/auth/demo";
import { getSettings } from "@/lib/db/repository";
import { runDailyPipeline } from "@/lib/pipeline/runDaily";
import {
  missingProfileFields,
  profileGateMessage,
} from "@/lib/pipeline/profile-gate";
import { PipelineRunResult } from "@/lib/pipeline/types";

export async function triggerManualRun(): Promise<PipelineRunResult> {
  await requireAuth();
  assertWritable("Run pipeline");

  const missing = missingProfileFields(await getSettings());
  if (missing.length > 0) {
    throw new Error(profileGateMessage(missing));
  }

  console.log("🚀 Manual pipeline run triggered from dashboard.");
  const result = await runDailyPipeline();

  revalidatePath("/");
  revalidatePath("/runs");

  return result;
}
