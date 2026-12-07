import { z } from "zod";
import {
  DeliverableChecklistItemSchema,
  EditableBriefSchema,
  PrioritizedQuestionSchema,
  VerifiedAnalysisResultSchema,
} from "../pipeline/schema.ts";

export const SavedDeliverableItemSchema = DeliverableChecklistItemSchema.extend({
  manual: z.boolean().optional(),
});

export const SaveBriefPayloadSchema = z.object({
  title: z.string().trim().min(1).max(200),
  raw_text: z.string().min(1).max(10_000),
  analysis_json: VerifiedAnalysisResultSchema,
  editable_brief_json: EditableBriefSchema,
  deliverables_json: z.array(SavedDeliverableItemSchema).max(100),
  questions_json: z.array(PrioritizedQuestionSchema).min(1).max(25),
});
export type SaveBriefPayload = z.infer<typeof SaveBriefPayloadSchema>;

export const UpdateBriefPayloadSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    editable_brief_json: EditableBriefSchema.optional(),
    deliverables_json: z.array(SavedDeliverableItemSchema).max(100).optional(),
    questions_json: z.array(PrioritizedQuestionSchema).min(1).max(25).optional(),
  })
  .refine(
    (data) => Object.values(data).some((value) => value !== undefined),
    { message: "At least one field must be provided to update." },
  );
export type UpdateBriefPayload = z.infer<typeof UpdateBriefPayloadSchema>;

export const SavedBriefRecordSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  title: z.string(),
  raw_text: z.string(),
  analysis_json: VerifiedAnalysisResultSchema,
  editable_brief_json: EditableBriefSchema,
  deliverables_json: z.array(SavedDeliverableItemSchema),
  questions_json: z.array(PrioritizedQuestionSchema),
  created_at: z.string(),
  updated_at: z.string(),
});
export type SavedBriefRecord = z.infer<typeof SavedBriefRecordSchema>;

export function deriveBriefTitle(rawText: string): string {
  const firstNonEmptyLine = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);

  if (!firstNonEmptyLine) return "Untitled Client Brief";
  return firstNonEmptyLine.length <= 80
    ? firstNonEmptyLine
    : `${firstNonEmptyLine.slice(0, 77).trimEnd()}...`;
}
