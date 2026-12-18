import { DocumentResponseError, readDocumentResource } from "../../../web/src/components/documentResource";

afterEach(()=>{jest.restoreAllMocks();jest.useRealTimers();});

test("reads the complete body with private request options and preserves cancellation",async()=>{
  const fetch=jest.spyOn(global,"fetch").mockResolvedValue(new Response(JSON.stringify({text:"Nội dung"}),{headers:{"content-type":"application/json"}}));
  expect(await readDocumentResource("http://fixture/document",{headers:{authorization:"Bearer fixture"}},response=>response.json())).toEqual({text:"Nội dung"});
  expect(fetch).toHaveBeenCalledWith("http://fixture/document",expect.objectContaining({cache:"no-store",headers:{authorization:"Bearer fixture"},signal:expect.any(AbortSignal)}));
});
test.each([401,403,404,503])("returns a safe status error for HTTP %s",async status=>{
  jest.spyOn(global,"fetch").mockResolvedValue(new Response("private storage detail",{status}));
  const consume=jest.fn();
  await expect(readDocumentResource("http://fixture",{},consume)).rejects.toMatchObject({status,message:"Document resource unavailable"});
  expect(consume).not.toHaveBeenCalled();
});
test("network failure remains retryable instead of leaving a pending operation",async()=>{
  jest.spyOn(global,"fetch").mockRejectedValueOnce(new Error("network"))
    .mockResolvedValueOnce(new Response("recovered"));
  await expect(readDocumentResource("http://fixture",{},r=>r.text())).rejects.toThrow("network");
  await expect(readDocumentResource("http://fixture",{},r=>r.text())).resolves.toBe("recovered");
});
test.each(["headers","body"])("a stalled %s read hits its deadline and aborts the fetch",async stage=>{
  jest.useFakeTimers();
  const fetch=jest.spyOn(global,"fetch").mockImplementation(async()=>stage==="headers"?new Promise<Response>(()=>undefined):new Response("ok"));
  const pending=readDocumentResource("http://fixture",{},()=>new Promise<string>(()=>undefined),50);
  const rejected=expect(pending).rejects.toThrow("timed out");
  await jest.advanceTimersByTimeAsync(51);await rejected;
  expect(fetch.mock.calls[0]![1]!.signal!.aborted).toBe(true);
  expect(jest.getTimerCount()).toBe(0);
});
test("navigation abort cancels a running request even when a consumer ignores abort",async()=>{
  const fetch=jest.spyOn(global,"fetch").mockImplementation(async()=>new Promise<Response>(()=>undefined));
  const controller=new AbortController();
  const pending=readDocumentResource("http://fixture",{signal:controller.signal},r=>r.text());
  const rejected=expect(pending).rejects.toMatchObject({name:"AbortError"});controller.abort();await rejected;
  expect(fetch.mock.calls[0]![1]!.signal!.aborted).toBe(true);
});
test("does not fetch an already cancelled request or leave a timer after success",async()=>{
  jest.useFakeTimers();const fetch=jest.spyOn(global,"fetch").mockResolvedValue(new Response("done"));
  const controller=new AbortController();controller.abort();
  await expect(readDocumentResource("http://fixture",{signal:controller.signal},r=>r.text())).rejects.toMatchObject({name:"AbortError"});
  expect(fetch).not.toHaveBeenCalled();
  await readDocumentResource("http://fixture",{},r=>r.text(),50);
  expect(jest.getTimerCount()).toBe(0);
  expect(new DocumentResponseError(404).status).toBe(404);
});
