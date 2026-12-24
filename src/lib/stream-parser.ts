import { analysisSchema, type Analysis } from "./types";

const OPEN = "<analysis>";
const CLOSE = "</analysis>";
/** If the analysis block hasn't closed after this many characters, give up. */
const MAX_HEADER_CHARS = 4000;

export type ParserOutput =
  | { kind: "analysis"; analysis: Analysis }
  | { kind: "text"; text: string };

export class AnalysisFormatError extends Error {}

/**
 * Splits the model's streamed text into the analysis JSON (sent once, as soon
 * as it is complete) and the reply text (passed through as it arrives).
 *
 * The model is asked to write `<analysis>{...}</analysis>` and then the reply.
 * Text chunks can split the tags anywhere, so the parser buffers until the
 * closing tag has arrived.
 */
export class ReplyStreamParser {
  private buffer = "";
  private analysisDone = false;
  private replyStarted = false;

  push(chunk: string): ParserOutput[] {
    if (this.analysisDone) {
      return this.emitText(chunk);
    }

    this.buffer += chunk;
    const closeAt = this.buffer.indexOf(CLOSE);
    if (closeAt === -1) {
      if (this.buffer.length > MAX_HEADER_CHARS) {
        throw new AnalysisFormatError("The analysis block never closed.");
      }
      return [];
    }

    const header = this.buffer.slice(0, closeAt);
    const rest = this.buffer.slice(closeAt + CLOSE.length);
    this.buffer = "";
    this.analysisDone = true;

    const analysis = parseAnalysis(header);
    return [{ kind: "analysis", analysis }, ...this.emitText(rest)];
  }

  /** Call when the stream ends. Throws if the analysis never arrived. */
  finish(): void {
    if (!this.analysisDone) {
      throw new AnalysisFormatError("The response ended before the analysis block.");
    }
  }

  private emitText(text: string): ParserOutput[] {
    if (!this.replyStarted) {
      // Drop the blank lines between the closing tag and the reply.
      text = text.replace(/^\s+/, "");
      if (text.length === 0) return [];
      this.replyStarted = true;
    }
    return text.length > 0 ? [{ kind: "text", text }] : [];
  }
}

export function parseAnalysis(header: string): Analysis {
  const openAt = header.indexOf(OPEN);
  const raw = (openAt === -1 ? header : header.slice(openAt + OPEN.length)).trim();

  // Tolerate a ```json fence around the object.
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end <= start) {
    throw new AnalysisFormatError("No JSON object in the analysis block.");
  }

  let json: unknown;
  try {
    json = JSON.parse(raw.slice(start, end + 1));
  } catch {
    throw new AnalysisFormatError("The analysis block is not valid JSON.");
  }

  const result = analysisSchema.safeParse(json);
  if (!result.success) {
    throw new AnalysisFormatError("The analysis JSON does not match the schema.");
  }
  return result.data;
}
