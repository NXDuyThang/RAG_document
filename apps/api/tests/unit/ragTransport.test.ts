import { RagRequestError, readRagResponse, retryAfterSeconds } from "../../../web/src/components/ragTransport";

const answer = { data: { chat_id: "chat", session_id: "session", status: "COMPLETED", answer: "Nghỉ phép 12 ngày.", citations: [], latency_ms: 3 } };
function stream(text: string, chunkSize = 7) {
  const bytes = new TextEncoder().encode(text);
  return new Response(new ReadableStream({ start(controller) {
    for (let offset = 0; offset < bytes.length; offset += chunkSize) controller.enqueue(bytes.slice(offset, offset + chunkSize));
    controller.close();
  } }), { headers: { "content-type": "text/event-stream" } });
}

test("decodes split UTF-8 frames, reports stages and returns only the terminal result", async () => {
  const progress = jest.fn();
  const response = stream(`: heartbeat\n\nevent: progress\ndata: {"stage":"understanding"}\n\nevent: progress\ndata: {"stage":"finding"}\n\nevent: progress\ndata: {"stage":"generating"}\n\nevent: result\ndata: ${JSON.stringify(answer)}\n\n`, 1);
  await expect(readRagResponse(response, progress)).resolves.toEqual(answer);
  expect(progress.mock.calls).toEqual([["understanding"], ["finding"], ["generating"]]);
});

test("keeps JSON clients compatible and honors retry headers without automatic resubmission", async () => {
  await expect(readRagResponse(new Response(JSON.stringify(answer)), jest.fn())).resolves.toEqual(answer);
  await expect(readRagResponse(new Response("", { status: 429, headers: { "Retry-After": "45" } }), jest.fn())).rejects.toMatchObject({ status: 429, retryAfterSeconds: 45 });
  expect(retryAfterSeconds("bad")).toBeUndefined();
  expect(retryAfterSeconds("Wed, 01 Jan 2025 00:00:10 GMT", Date.parse("2025-01-01T00:00:00Z"))).toBe(10);
});

test("does not accept partial text or a failed/revoked streamed answer", async () => {
  await expect(readRagResponse(stream('event: progress\ndata: {"stage":"generating","answer":"PRIVATE"}\n\n'), jest.fn())).rejects.toThrow("before a verified answer");
  await expect(readRagResponse(stream('event: failure\ndata: {"status":403,"answer":"PRIVATE"}\n\n'), jest.fn())).rejects.toBeInstanceOf(RagRequestError);
  await expect(readRagResponse(stream('event: result\ndata: {"data":{"answer":"PRIVATE"}}\n\n'), jest.fn())).rejects.toThrow("Invalid result");
});
