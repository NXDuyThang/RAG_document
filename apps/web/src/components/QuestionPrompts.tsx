import AnimatedIcon, { type AnimatedIconName } from "./AnimatedIcon";
import styles from "./QuestionPrompts.module.css";

type Prompt = { text: string; icon?: AnimatedIconName };

export default function QuestionPrompts({ prompts, disabled, onSelect, draft = false }: {
  prompts: Prompt[];
  disabled?: boolean;
  onSelect: (text: string) => void;
  draft?: boolean;
}) {
  return <div className={styles.prompts} data-prompts>
    <p>{draft ? "Chọn một câu để chỉnh sửa trước khi gửi" : "Chọn một câu để hỏi ngay"}</p>
    <ul>
      {prompts.map(({ text, icon }) => (
        <li key={text}>
          <button type="button" disabled={disabled} onClick={() => onSelect(text)}>
            <AnimatedIcon name={icon ?? "chat"} size={19} />
            <span className={styles.text}>{text}</span>
            <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d={draft ? "M5 5v8a3 3 0 0 0 3 3h12m-5-5 5 5-5 5" : "M5 19 19 5M6 5h13v13"} />
            </svg>
          </button>
        </li>
      ))}
    </ul>
  </div>;
}
