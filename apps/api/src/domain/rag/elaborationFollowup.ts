import { normalizeMetadata } from "./metadataQuestions";

/** Only self-contained requests to expand the previous answer, never a new topic. */
export function requestsElaboration(question: string): boolean {
  const plain = normalizeMetadata(question).replace(/[?!.]+$/u, "").trim();
  return /^(?:(?:ban|ban co the) )?(?:(?:hay|vui long) )?(?:noi|giai thich|trinh bay|phan tich|lam|mo ta|viet) (?:ro|ky|chi tiet|cu the|them|dai)(?: hon)?(?: (?:giup|cho) (?:toi|minh))?(?: (?:duoc khong|khong|nhe|di|a))?$/u.test(plain)
    || /^(?:chi tiet|cu the|ro) hon(?: (?:duoc khong|nhe|di))?$/u.test(plain);
}

const prefix = "Giải thích chi tiết, làm rõ từng ý về yêu cầu sau: ";
const formatPrefixes = {
  table: "Trình bày bằng bảng Markdown, giữ nguyên chủ đề của yêu cầu sau: ",
  prose: "Trình bày bằng đoạn văn, giữ nguyên chủ đề của yêu cầu sau: ",
};
export type AnswerFollowup = "elaboration" | keyof typeof formatPrefixes;

export function answerFollowup(question: string): AnswerFollowup | undefined {
  if (requestsElaboration(question)) return "elaboration";
  const plain = normalizeMetadata(question).replace(/[?!.]+$/u, "").trim()
    .replace(/^(?:(?:ban co the|ban|hay|vui long) )+/u, "")
    .replace(/(?: (?:(?:giup|cho) (?:toi|minh)|duoc khong|nhe|di|a))+$/u, "");
  const match = plain.match(/^(?:(?:tao|lap|ke|viet|trinh bay|chuyen|doi)(?: (?:lai|no|phan (?:nay|tren)|noi dung (?:nay|tren|vua roi)|cau tra loi (?:nay|tren|vua roi)))?(?: (?:thanh|sang|bang|duoi dang))? )?(bang(?: markdown)?|(?:mot )?doan van)$/u);
  return match ? match[1]!.startsWith("bang") ? "table" : "prose" : undefined;
}

export function followupQuestion(topic: string, kind: AnswerFollowup): string {
  const prefixes = [prefix, ...Object.values(formatPrefixes)];
  let subject = topic;
  for (let matched = true; matched;) {
    const previous = prefixes.find(value => subject.startsWith(value));
    matched = Boolean(previous);
    if (previous) subject = subject.slice(previous.length);
  }
  return (kind === "elaboration" ? prefix : formatPrefixes[kind]) + subject;
}

export function followupAnswerFormat(question: string): "table" | "prose" | undefined {
  return (Object.keys(formatPrefixes) as Array<keyof typeof formatPrefixes>).find(kind => question.startsWith(formatPrefixes[kind]));
}

export function elaborationQuestion(topic: string): string {
  // Repeated requests must not grow a nested chain of instructions.
  return followupQuestion(topic, "elaboration");
}
