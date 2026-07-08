import { z } from "zod";

/** Semantic column types the classifier may return. */
export const SemanticType = z.enum([
  "фио",
  "город",
  "страна",
  "должность",
  "компания",
  "адрес",
  "email",
  "телефон",
  "дата",
  "число",
  "прочее",
]);
export type SemanticType = z.infer<typeof SemanticType>;

/** Types treated as PII — never sent for value-normalization, flagged for the landing claim. */
export const PII_TYPES = new Set<SemanticType>(["фио", "email", "телефон", "адрес"]);

/** Free-text types worth normalizing with the LLM. */
export const NORMALIZABLE_TYPES = new Set<SemanticType>(["город", "страна", "должность", "компания"]);

export const ClassifyResponse = z.object({
  results: z.array(z.object({ column: z.string(), type: SemanticType })),
});
export type ClassifyResponse = z.infer<typeof ClassifyResponse>;

export const NormalizeResponse = z.object({
  results: z.array(z.object({ input: z.string(), canonical: z.string() })),
});
export type NormalizeResponse = z.infer<typeof NormalizeResponse>;
