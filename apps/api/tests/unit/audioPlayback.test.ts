import { audioSectionAt } from "../../../web/src/components/audioPlayback";
import type { DocumentAudioDto } from "@document-rag/contracts";

const audio = { duration_seconds: 30, sections: [{ index: 0, start_seconds: 0, duration_seconds: 10 }, { index: 1, start_seconds: 10, duration_seconds: 20 }] } as DocumentAudioDto;
test("seeks across stored audio sections and clamps transport boundaries", () => {
  expect(audioSectionAt(audio, -5)).toMatchObject({ section: { index: 0 }, offset: 0 });
  expect(audioSectionAt(audio, 10)).toMatchObject({ section: { index: 1 }, offset: 0 });
  expect(audioSectionAt(audio, 15)).toMatchObject({ section: { index: 1 }, offset: 5 });
  expect(audioSectionAt(audio, 100)).toMatchObject({ section: { index: 1 }, offset: 20 });
  expect(audioSectionAt(audio, NaN)).toMatchObject({ section: { index: 0 }, offset: 0 });
  expect(audioSectionAt({ ...audio, sections: [] }, 0)).toBeNull();
});
