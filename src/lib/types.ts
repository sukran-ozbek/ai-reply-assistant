import { z } from "zod";

export const CATEGORIES = ["complaint", "appointment", "pricing", "question", "other"] as const;
export const URGENCIES = ["low", "medium", "high"] as const;
export const TONES = ["formal", "friendly"] as const;
export const REPLY_LANGUAGES = ["auto", "en", "tr"] as const;

export const MAX_MESSAGE_LENGTH = 2000;
export const MAX_CONTEXT_LENGTH = 800;

/** What the browser sends to POST /api/reply. */
export const replyRequestSchema = z.object({
  message: z.string().trim().min(5).max(MAX_MESSAGE_LENGTH),
  businessName: z.string().trim().min(1).max(80),
  businessType: z.string().trim().min(1).max(80),
  businessContext: z.string().trim().max(MAX_CONTEXT_LENGTH).default(""),
  tone: z.enum(TONES),
  replyLanguage: z.enum(REPLY_LANGUAGES),
});
export type ReplyRequest = z.infer<typeof replyRequestSchema>;

/** The analysis block the model writes before the reply draft. */
export const analysisSchema = z.object({
  category: z.enum(CATEGORIES),
  urgency: z.enum(URGENCIES),
  urgencyReason: z.string().max(300),
  summary: z.string().max(300),
  language: z.enum(["en", "tr", "other"]),
  suggestedActions: z.array(z.string().max(160)).max(3),
});
export type Analysis = z.infer<typeof analysisSchema>;

/** One line of the NDJSON stream the API route returns. */
export type StreamEvent =
  | { type: "meta"; analysis: Analysis; demo: boolean; remaining: number | null }
  | { type: "delta"; text: string }
  | { type: "done" }
  | { type: "error"; message: string };
