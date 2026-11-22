import { normalizeMetadata } from "./metadataQuestions";

type SocialIntent = "GREETING" | "THANKS" | "GOODBYE" | "HELP" | "WELLBEING" | "ACKNOWLEDGEMENT" | "APOLOGY";

const replies: Record<SocialIntent, string> = {
  GREETING: "Xin chào! Tôi là trợ lý tra cứu tài liệu nội bộ. Tôi có thể giúp gì cho bạn?",
  THANKS: "Rất vui được hỗ trợ bạn! Bạn còn cần tôi giúp gì về tài liệu không?",
  GOODBYE: "Tạm biệt bạn! Khi cần tra cứu tài liệu, bạn cứ quay lại nhé.",
  HELP: "Tôi có thể giúp bạn tìm tài liệu, đọc và tóm tắt nội dung, so sánh nhiều tài liệu và xem các quan hệ đã được xác nhận trong phạm vi bạn được phép truy cập. Bạn muốn tôi giúp gì?",
  WELLBEING: "Cảm ơn bạn đã hỏi thăm! Tôi luôn sẵn sàng hỗ trợ. Tôi có thể giúp gì cho bạn?",
  ACKNOWLEDGEMENT: "Bạn còn cần tôi giúp gì về tài liệu không?",
  APOLOGY: "Không sao bạn nhé! Tôi có thể giúp gì cho bạn?",
};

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
