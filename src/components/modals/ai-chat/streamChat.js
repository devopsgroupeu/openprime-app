import authService from "../../../services/authService";

// An answer that sends nothing for this long is given up on. The first chunk
// gets longer: the backend sends nothing while it retries a throttled model
// or falls back to a non-streaming answer.
export const STALL_MS = 60_000;
export const FIRST_CHUNK_MS = 120_000;
const EMPTY_ANSWER = "Aura sent an answer without text";

/**
 * POST /ai/chat with `body` and read its event stream, passing each `data:`
 * event to `onEvent`. Returns `stop()` and `finished`, which resolves with how
 * the answer ended: "done", "stopped" (stop() was called) or "timeout" (no
 * first chunk for FIRST_CHUNK_MS, then none for STALL_MS), and rejects when
 * the request or `onEvent` fails, or the answer ends without any text.
 * Ending early closes the connection, so the backend stops the model too.
 */
export function streamChat(body, onEvent) {
  const controller = new AbortController();
  let reader = null;
  let stall;
  const watch = (ms) => {
    clearTimeout(stall);
    stall = setTimeout(() => controller.abort("timeout"), ms);
  };
  // Ends a read that is waiting for the next chunk.
  controller.signal.addEventListener("abort", () => {
    reader?.cancel().catch(() => {});
  });

  const finished = (async () => {
    watch(FIRST_CHUNK_MS);
    try {
      const res = await authService.makeAuthenticatedRequest("/ai/chat", {
        method: "POST",
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) throw new Error("Aura is unavailable");

      reader = res.body.getReader();
      const decoder = new TextDecoder();
      // A read can end inside a line (the backend sends a whole answer as
      // one large event): the rest waits for the next read.
      let buffer = "";
      // A model can end its answer without text (its whole budget went to
      // reasoning): that is a failed answer, not an empty one.
      let answered = false;
      const handleLine = (line) => {
        if (!line.startsWith("data: ")) return;
        let data;
        try {
          data = JSON.parse(line.replace(/^data: /, ""));
        } catch {
          return; // a malformed line
        }
        if (data.chunk) answered = true;
        if (data.done && !answered) throw new Error(EMPTY_ANSWER);
        // Outside the try: a failing handler fails the answer.
        onEvent(data);
      };
      while (!controller.signal.aborted) {
        const { done, value } = await reader.read();
        if (controller.signal.aborted) break;
        if (done) {
          handleLine(buffer + decoder.decode());
          break;
        }
        watch(STALL_MS);
        const lines = (buffer + decoder.decode(value, { stream: true })).split(
          "\n",
        );
        buffer = lines.pop();
        lines.forEach((line) => handleLine(line));
      }
      if (!controller.signal.aborted && !answered)
        throw new Error(EMPTY_ANSWER);
    } catch (err) {
      if (!controller.signal.aborted) {
        // A failed handler ends the answer: close the connection too.
        reader?.cancel().catch(() => {});
        throw err;
      }
    } finally {
      clearTimeout(stall);
    }
    return controller.signal.aborted ? controller.signal.reason : "done";
  })();

  return { stop: () => controller.abort("stopped"), finished };
}
