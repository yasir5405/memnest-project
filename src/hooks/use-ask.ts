"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { ApiResponse } from "@/lib/api-response";
import { MESSAGES } from "@/lib/messages";
import type { AskEvent, AskSource } from "@/lib/types";

export type AskTurn = {
  id: string;
  question: string;
  sources: AskSource[];
  answer: string;
  status: "retrieving" | "streaming" | "done" | "error";
  notFound: boolean;
  error: string | null;
};

const MAX_HISTORY = 8;

/** In-session Ask history with streamed answers (NDJSON from POST /api/ask). */
export function useAsk() {
  const [turns, setTurns] = useState<AskTurn[]>([]);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const update = useCallback((id: string, patch: (turn: AskTurn) => Partial<AskTurn>) => {
    setTurns((all) => all.map((turn) => (turn.id === id ? { ...turn, ...patch(turn) } : turn)));
  }, []);

  const ask = useCallback(
    async (question: string) => {
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setTurns((all) => [
        ...all.slice(-(MAX_HISTORY - 1)),
        { id, question, sources: [], answer: "", status: "retrieving", notFound: false, error: null },
      ]);

      try {
        const response = await fetch("/api/ask", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question }),
          signal: controller.signal,
        });

        if (!response.ok || !response.body) {
          let message: string = MESSAGES.ask.failed;
          try {
            const body = (await response.json()) as ApiResponse<null>;
            message = body.error?.message ?? body.message ?? message;
          } catch {
            // Non-JSON error body: keep the default message.
          }
          update(id, () => ({ status: "error", error: message }));
          return;
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        const handle = (event: AskEvent) => {
          switch (event.type) {
            case "sources":
              update(id, () => ({ sources: event.sources, status: "streaming" }));
              break;
            case "delta":
              update(id, (turn) => ({ answer: turn.answer + event.text }));
              break;
            case "done":
              update(id, () => ({ answer: event.answer, notFound: event.notFound, status: "done" }));
              break;
            case "error":
              update(id, () => ({ status: "error", error: event.message }));
              break;
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let newline = buffer.indexOf("\n");
          while (newline !== -1) {
            const line = buffer.slice(0, newline).trim();
            buffer = buffer.slice(newline + 1);
            if (line) handle(JSON.parse(line) as AskEvent);
            newline = buffer.indexOf("\n");
          }
        }
        if (buffer.trim()) handle(JSON.parse(buffer) as AskEvent);
        // Stream ended without a terminal event.
        update(id, (turn) => (turn.status === "streaming" || turn.status === "retrieving" ? { status: "done" } : {}));
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error("[ask] stream failed", error);
        update(id, () => ({ status: "error", error: MESSAGES.ask.failed }));
      }
    },
    [update],
  );

  const pending = turns.some((t) => t.status === "retrieving" || t.status === "streaming");
  const clear = useCallback(() => {
    controllerRef.current?.abort();
    setTurns([]);
  }, []);

  return { turns, ask, pending, clear };
}
