import { fail, handleError, readJson } from "@/lib/api-response";
import { NOT_FOUND_ANSWER } from "@/lib/constants";
import { connectDB } from "@/lib/db";
import { MESSAGES } from "@/lib/messages";
import type { AskEvent } from "@/lib/types";
import { askSchema } from "@/lib/validators";
import { requireUser } from "@/lib/session";
import { ASK_SYSTEM_INSTRUCTION, CitationFilter, buildAskContext, isNotFoundAnswer, stripInvalidCitations } from "@/server/ask";
import { isAiEnabled } from "@/server/gemini";
import { streamAnswer } from "@/server/llm";

export const maxDuration = 60;

/**
 * Streams NDJSON events: first `sources` (so cards render right away), then
 * `delta` text as it's generated, then `done` with the citation-verified answer.
 * Errors before streaming starts use the usual ApiResponse JSON shape.
 */
export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const { question } = askSchema.parse(await readJson(request));
    if (!isAiEnabled()) return fail(MESSAGES.ask.aiOff, 503);
    await connectDB();

    const context = await buildAskContext(user.id, question);
    const encoder = new TextEncoder();

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (event: AskEvent) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        send({ type: "sources", sources: context.sources });

        if (context.sources.length === 0) {
          send({ type: "delta", text: NOT_FOUND_ANSWER });
          send({ type: "done", answer: NOT_FOUND_ANSWER, notFound: true });
          controller.close();
          return;
        }

        const filter = new CitationFilter(context.sources.length);
        let raw = "";
        try {
          for await (const text of streamAnswer(ASK_SYSTEM_INSTRUCTION, context.prompt)) {
            raw += text;
            const safe = filter.push(text);
            if (safe) send({ type: "delta", text: safe });
          }
          const tail = filter.flush();
          if (tail) send({ type: "delta", text: tail });

          const answer = stripInvalidCitations(raw, context.sources.length).replace(/[ \t]+([.,;:!?])/g, "$1").trim();
          const notFound = !answer || isNotFoundAnswer(answer);
          send({ type: "done", answer: notFound ? NOT_FOUND_ANSWER : answer, notFound });
        } catch (error) {
          console.error("[api] POST /api/ask stream failed:", error);
          send({ type: "error", message: MESSAGES.ask.failed });
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    return handleError(error, "POST /api/ask");
  }
}
