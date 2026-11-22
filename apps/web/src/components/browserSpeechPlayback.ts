import { splitSpeechText } from "./speechVoice";

/** Keep one short utterance active and ignore late events after stop/restart. */
export function createBrowserSpeechPlayback<T>(options: {
  create: (text: string, ended: () => void, failed: () => void) => T;
  speak: (utterance: T) => void;
  cancel: () => void;
  finished: (failed: boolean) => void;
}) {
  let generation = 0;
  function stop() { generation += 1; options.cancel(); }
  return {
    stop,
    start(text: string) {
      stop();
      const chunks = splitSpeechText(text, 240);
      if (!chunks.length) return false;
      const current = generation;
      function next(index: number) {
        if (current !== generation) return;
        if (index >= chunks.length) { options.finished(false); return; }
        const utterance = options.create(chunks[index]!, () => next(index + 1), () => { if (current === generation) { generation += 1; options.finished(true); } });
        options.speak(utterance);
      }
      next(0);
      return true;
    },
  };
}
