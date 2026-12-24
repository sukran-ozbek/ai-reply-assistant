import Anthropic from "@anthropic-ai/sdk";
import { mockResponse } from "@/lib/mock";
import { buildUserPrompt, SYSTEM_PROMPT } from "@/lib/prompt";
import { clientKey, limiter } from "@/lib/rate-limit";
import { AnalysisFormatError, ReplyStreamParser } from "@/lib/stream-parser";
import { replyRequestSchema, type ReplyRequest, type StreamEvent } from "@/lib/types";

const MODEL = process.env.ANTHROPIC_MODEL ?? "claude-opus-5-6";
const MOCK_AI = process.env.MOCK_AI === "true";

// Server-side refusal fallback is available for these model families.
const FALLBACK_MODELS = /^claude-(opus-5|sonnet-5-[56]|fable-5)/;

const encoder = new TextEncoder();
const line = (event: StreamEvent) => encoder.encode(JSON.stringify(event) + "\n");

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be JSON." }, { status: 400 });
  }

  const parsed = replyRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: "Please check the form: the message needs 5 to 2,000 characters." },
      { status: 400 },
    );
  }

  const key = clientKey(request.headers);
  const limit = limiter.take(key);
  if (!limit.allowed) {
    const error =
      limit.reason === "global"
        ? "The demo has reached today's total limit. Please try again tomorrow."
        : "You've used today's demo requests. Please try again tomorrow.";
    return Response.json({ error }, { status: 429 });
  }

  const stream = MOCK_AI
    ? mockStream(parsed.data, limit.remaining)
    : claudeStream(parsed.data, limit.remaining, () => limiter.refund(key));

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function claudeStream(req: ReplyRequest, remaining: number, refund: () => void): ReadableStream<Uint8Array> {
  const client = new Anthropic();
  const abort = new AbortController();

  return new ReadableStream({
    async start(controller) {
      const parser = new ReplyStreamParser();
      let sentAnything = false;

      try {
        const messageStream = client.beta.messages.stream(
          {
            model: MODEL,
            max_tokens: 8000,
            // Classification plus a short draft doesn't need deep reasoning.
            output_config: { effort: "low" },
            system: SYSTEM_PROMPT,
            messages: [{ role: "user", content: buildUserPrompt(req) }],
            ...(FALLBACK_MODELS.test(MODEL)
              ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
              : {}),
          },
          { signal: abort.signal },
        );

        for await (const event of messageStream) {
          if (event.type !== "content_block_delta" || event.delta.type !== "text_delta") continue;

          for (const out of parser.push(event.delta.text)) {
            if (out.kind === "analysis") {
              controller.enqueue(line({ type: "meta", analysis: out.analysis, demo: false, remaining }));
            } else {
              controller.enqueue(line({ type: "delta", text: out.text }));
            }
            sentAnything = true;
          }
        }

        const final = await messageStream.finalMessage();
        if (final.stop_reason === "refusal") {
          if (!sentAnything) refund();
          controller.enqueue(line({ type: "error", message: "The AI declined to answer this message." }));
        } else {
          parser.finish();
          if (final.stop_reason === "max_tokens") {
            controller.enqueue(line({ type: "delta", text: "\n\n[The draft was cut off. Please try again.]" }));
          }
          controller.enqueue(line({ type: "done" }));
        }
      } catch (error) {
        if (!sentAnything) refund();
        controller.enqueue(line({ type: "error", message: describeError(error) }));
        if (!(error instanceof AnalysisFormatError)) console.error("Claude request failed:", error);
      } finally {
        controller.close();
      }
    },
    cancel() {
      // The browser went away: stop paying for tokens nobody will read.
      abort.abort();
    },
  });
}

function describeError(error: unknown): string {
  if (error instanceof AnalysisFormatError) {
    return "The AI answer came back in an unexpected format. Please try again.";
  }
  if (error instanceof Anthropic.AuthenticationError) {
    return "No valid Claude API key on the server. Add ANTHROPIC_API_KEY to .env.local, or set MOCK_AI=true to try the demo mode.";
  }
  if (error instanceof Anthropic.RateLimitError) {
    return "The AI service is busy right now. Please try again in a minute.";
  }
  if (error instanceof Anthropic.APIError) {
    return `The AI service returned an error (${error.status ?? "no status"}). Please try again.`;
  }
  if (error instanceof Error && error.message.includes("Could not resolve authentication")) {
    return "No Claude API key on the server. Add ANTHROPIC_API_KEY to .env.local, or set MOCK_AI=true to try the demo mode.";
  }
  return "Something went wrong while drafting the reply. Please try again.";
}

function mockStream(req: ReplyRequest, remaining: number): ReadableStream<Uint8Array> {
  const { analysis, reply } = mockResponse(req);
  const words = reply.split(/(\s+)/);

  return new ReadableStream({
    async start(controller) {
      await sleep(400);
      controller.enqueue(line({ type: "meta", analysis, demo: true, remaining }));
      for (let i = 0; i < words.length; i += 4) {
        controller.enqueue(line({ type: "delta", text: words.slice(i, i + 4).join("") }));
        await sleep(35);
      }
      controller.enqueue(line({ type: "done" }));
      controller.close();
    },
  });
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
