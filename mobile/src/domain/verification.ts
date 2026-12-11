import { z } from "zod";
import { Provider, Result } from "./types";
export const evidenceSchema = z
  .object({
    schemaVersion: z.literal("1"),
    decision: z.enum(["verified", "rejected", "uncertain"]),
    confidence: z.number().min(0).max(1),
    reasonCode: z.enum([
      "evidence_matches",
      "evidence_mismatch",
      "insufficient_visibility",
      "ambiguous_activity",
      "unsupported_evidence",
      "safety_refusal",
    ]),
    reason: z.string().min(1).max(300),
  })
  .strict();
export const jsonSchema = {
  type: "object",
  properties: {
    schemaVersion: { type: "string", enum: ["1"] },
    decision: { type: "string", enum: ["verified", "rejected", "uncertain"] },
    confidence: { type: "number", minimum: 0, maximum: 1 },
    reasonCode: {
      type: "string",
      enum: [
        "evidence_matches",
        "evidence_mismatch",
        "insufficient_visibility",
        "ambiguous_activity",
        "unsupported_evidence",
        "safety_refusal",
      ],
    },
    reason: { type: "string", minLength: 1, maxLength: 300 },
  },
  required: ["schemaVersion", "decision", "confidence", "reasonCode", "reason"],
  additionalProperties: false,
};
export function normalize(
  text: string,
  provider: Provider,
  model: string,
  finishedAt: number,
): Result {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(
      "The provider returned invalid JSON. Your proof was not rejected.",
    );
  }
  const validation = evidenceSchema.safeParse(parsed);
  if (!validation.success)
    throw new Error(
      "The provider returned an invalid verification response. Your proof was not rejected.",
    );
  const d = validation.data;
  const allowed =
    d.confidence >= 0.85 &&
    ((d.decision === "verified" && d.reasonCode === "evidence_matches") ||
      (d.decision === "rejected" && d.reasonCode === "evidence_mismatch"));
  return {
    ...d,
    modelDecision: d.decision,
    decision: allowed ? d.decision : "uncertain",
    provider,
    model,
    finishedAt,
    policyVersion: "1",
  };
}
