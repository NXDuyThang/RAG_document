import { createBrowserSpeechPlayback } from "../../../web/src/components/browserSpeechPlayback";

function fixture() {
  const speak = jest.fn(); const cancel = jest.fn(); const finished = jest.fn();
  const create = (text: string, ended: () => void, failed: () => void) => ({ text, ended, failed });
  return { playback: createBrowserSpeechPlayback({ create, speak, cancel, finished }), speak, cancel, finished };
}

test("reads long content sequentially in short chunks and finishes", () => {
  const { playback, speak, finished } = fixture();
  expect(playback.start("Nội dung tài liệu. ".repeat(100))).toBe(true);
  expect(speak).toHaveBeenCalledTimes(1);
  for (let index = 0; index < speak.mock.calls.length; index += 1) {
    const utterance = speak.mock.calls[index]![0];
    expect(utterance.text.length).toBeLessThanOrEqual(240);
    utterance.ended();
  }
  expect(finished).toHaveBeenCalledWith(false);
});

test("ignores delayed events after stop and after a repeated start", () => {
  const { playback, speak, finished, cancel } = fixture();
  playback.start("Bản cũ."); const old = speak.mock.calls[0]![0];
  playback.start("Bản mới."); old.ended(); old.failed();
  expect(speak).toHaveBeenCalledTimes(2); expect(finished).not.toHaveBeenCalled();
  playback.stop(); speak.mock.calls[1]![0].ended();
  expect(finished).not.toHaveBeenCalled(); expect(cancel).toHaveBeenCalledTimes(3);
});

test("rejects empty content and stops advancing after a synthesis failure", () => {
  const { playback, speak, finished } = fixture();
  expect(playback.start(" \n ")).toBe(false); expect(speak).not.toHaveBeenCalled();
  playback.start("Một câu. Câu tiếp theo.");
  const utterance = speak.mock.calls[0]![0]; utterance.failed(); utterance.ended();
  expect(finished).toHaveBeenCalledTimes(1); expect(finished).toHaveBeenCalledWith(true);
  expect(speak).toHaveBeenCalledTimes(1);
});
