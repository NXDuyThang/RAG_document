import { normalizeMetadata } from "./metadataQuestions";

export const socialIntents = ["GREETING", "THANKS", "GOODBYE", "HELP", "WELLBEING", "ACKNOWLEDGEMENT", "APOLOGY"] as const;
export type SocialIntent = typeof socialIntents[number];

const replies: Record<SocialIntent, string> = {
  GREETING: "Mình đây! Bạn muốn tra cứu gì trong tài liệu nội bộ?",
  THANKS: "Rất vui được hỗ trợ bạn!",
  GOODBYE: "Hẹn gặp lại bạn!",
  HELP: "Mình có thể giúp bạn tìm, giải thích và tóm tắt tài liệu nội bộ bạn được phép xem.",
  WELLBEING: "Cảm ơn bạn đã hỏi thăm! Mình sẵn sàng giúp bạn tra cứu.",
  ACKNOWLEDGEMENT: "Bạn còn cần mình giúp gì về tài liệu không?",
  APOLOGY: "Không sao bạn nhé! Mình có thể giúp gì?",
};

export function socialResponse(intent: SocialIntent): string {
  return replies[intent];
}

const patterns: Array<[SocialIntent, RegExp]> = [
  ["GREETING", /^(?:(?:xin )?chao(?: buoi (?:sang|trua|chieu|toi))?|hi|hello|hey|alo|good (?:morning|afternoon|evening))(?: (?:ban|anh chi|anh|chi|em|bot|ai|tro ly|there))?(?: (?:oi|nhe|a|nha))?$/u],
  ["THANKS", /^(?:cam on|camon|thanks|thank you)(?: (?:ban|anh|chi|em|bot|tro ly|rat|nhieu|nhe|nha|a))*$/u],
  ["GOODBYE", /^(?:tam biet|chao tam biet|hen gap lai|bye|goodbye|see you)(?: (?:ban|anh|chi|em|nhe|nha|a|bye))*$/u],
  ["HELP", /^(?:ban la ai|ban ten (?:la )?gi|ban (?:co the )?(?:lam (?:duoc )?(?:nhung )?gi|giup (?:duoc )?(?:nhung )?gi(?: cho toi)?|ho tro (?:duoc )?gi)|ban (?:co the )?(?:giup|ho tro) toi (?:duoc )?khong|toi can (?:giup do|ho tro)|toi co the hoi gi|giup toi voi|help(?: me)?|who are you|what can you do|can you help me)$/u],
  ["WELLBEING", /^(?:ban (?:co )?khoe (?:khong|ko)|ban the nao|dao nay ban the nao|how are you)$/u],
  ["ACKNOWLEDGEMENT", /^(?:ok|oke|okay|ok roi|duoc roi|da hieu|toi (?:da )?hieu roi|vang|u|um|dong y)(?: (?:ban|nhe|nha|a))*$/u],
  ["APOLOGY", /^(?:xin loi|sorry)(?: (?:ban|nhe|a))*$/u],
];

function intentFor(text: string): SocialIntent | undefined {
  const direct = patterns.find(([, pattern]) => pattern.test(text))?.[0];
  if (direct) return direct;
  // A greeting may precede a capability question without punctuation. Never
  // accept a prefix alone when the remaining text asks a document question.
  const withoutGreeting = text.replace(/^(?:(?:xin )?chao|hello|hi|hey)\s+/u, "");
  if (withoutGreeting !== text) return patterns.find(([, pattern]) => pattern.test(withoutGreeting))?.[0];
  return undefined;
}

/** Only complete, allow-listed social utterances bypass retrieval/model calls. */
export function socialReply(question: string): string | null {
  if (question.trim() === "👋") return replies.GREETING;
  const clauses = question.split(/[.!?;,\n]+/u).map((part) => normalizeMetadata(part).replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/gu, " ").trim()).filter(Boolean);
  if (!clauses.length) return null;
  const intents = clauses.map(intentFor);
  if (intents.some((intent) => !intent)) return null;
  const selected = (["HELP", "GOODBYE", "WELLBEING", "THANKS", "APOLOGY", "ACKNOWLEDGEMENT", "GREETING"] as SocialIntent[]).find((intent) => intents.includes(intent))!;
  return `${selected !== "GREETING" && intents.includes("GREETING") ? "Xin chào! " : ""}${replies[selected]}`;
}
