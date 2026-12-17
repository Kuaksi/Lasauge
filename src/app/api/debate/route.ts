import { runDebate } from "@/lib/debate";
import { MAX_HISTORY, MAX_QUESTION, MAX_REBUTTALS, type DebateEvent, type PastTurn } from "@/lib/protocol";

export const maxDuration = 300;

function parse(body: unknown): { question: string; rebuttals: number; history: PastTurn[] } | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const question = typeof b.question === "string" ? b.question.trim() : "";
  if (!question || question.length > MAX_QUESTION) return null;
  const n = Number(b.rebuttals);
  const rebuttals = Number.isInteger(n) ? Math.min(Math.max(n, 0), MAX_REBUTTALS) : 1;
  const history = Array.isArray(b.history)
    ? b.history
        .filter((t): t is PastTurn => !!t && typeof t.question === "string" && typeof t.verdict === "string")
        .slice(-MAX_HISTORY)
        .map((t) => ({ question: t.question.slice(0, MAX_QUESTION), verdict: t.verdict.slice(0, 6000) }))
    : [];
  return { question, rebuttals, history };
}

export async function POST(request: Request) {
  const input = parse(await request.json().catch(() => null));
  if (!input) return Response.json({ error: `Ask a question (up to ${MAX_QUESTION} characters).` }, { status: 400 });

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const emit = (e: DebateEvent) => {
        if (open) controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
      };
      try {
        await runDebate(input.question, input.rebuttals, input.history, emit, request.signal);
        emit({ type: "done" });
      } catch (err) {
        if (!request.signal.aborted) {
          console.error("debate failed", err);
          emit({ type: "abort", message: "The debate stopped because of an unexpected error." });
        }
      } finally {
        open = false;
        try {
          controller.close();
        } catch {
          // Already closed because the browser went away.
        }
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
