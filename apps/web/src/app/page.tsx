import Image from "next/image";
import Link from "next/link";
import AnimatedIcon from "../components/AnimatedIcon";
import ThemeControl from "../components/ThemeControl";
import { KnowledgeMark } from "../components/KnowledgeHubBrand";
import "./home.css";

function Sparkle() {
  return <svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="m15 3 3.3 9.7L28 16l-9.7 3.3L15 29l-3.3-9.7L2 16l9.7-3.3Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /><path d="m26 2 1 3 3 1-3 1-1 3-1-3-3-1 3-1Z" fill="currentColor" /></svg>;
}
export default function HomePage() {
  return <main className="hub-home">
    <a className="hub-skip" href="#noi-dung">Đến nội dung chính</a>
    <header className="hub-header"><div className="hub-header-inner">
      <Link className="hub-brand" href="/" aria-label="AI Knowledge Hub — Trang chủ"><KnowledgeMark /><strong>AI Knowledge Hub</strong></Link>
      <div className="hub-account"><ThemeControl /><Link href="/login" className="hub-signin"><AnimatedIcon name="user" size={19} /><span>Đăng nhập</span></Link></div>
    </div></header>
    <section className="hub-hero" id="noi-dung" aria-labelledby="hub-title">
      <Image className="hub-hero-image" src="/images/knowledge-hub-hero.webp" alt="" fill priority sizes="100vw" />
      <div className="hub-hero-shade" />
      <div className="hub-hero-inner"><div className="hub-copy">
        <span className="hub-eyebrow"><Sparkle />Nền tảng tri thức nội bộ ứng dụng AI</span>
        <h1 id="hub-title">AI Knowledge Hub</h1>
        <h2>Biến tri thức thành<br /><span className="hub-emphasis">sức mạnh<svg viewBox="0 0 240 22" preserveAspectRatio="none" aria-hidden="true"><path d="M4 17C70 0 155 0 236 11" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" /></svg></span> làm việc</h2>
        <p>Lưu trữ, tìm kiếm và khai thác tri thức nội bộ của doanh nghiệp với sự hỗ trợ của AI – nhanh hơn, chính xác hơn và hiệu quả hơn.</p>
        <div className="hub-actions"><Link className="hub-primary" href="/documents"><AnimatedIcon name="folder" size={25} />Khám phá kho tài liệu<AnimatedIcon name="arrow" size={21} /></Link><Link className="hub-secondary" href="/ask"><AnimatedIcon name="chat" size={26} />Hỏi đáp với AI</Link></div>
      </div></div>
    </section>
    <section className="hub-features" aria-label="Giá trị của nền tảng">
      <article className="hub-feature hub-storage"><span className="hub-feature-icon"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" aria-hidden="true"><path d="m4 13 20-10 20 10-20 10ZM4 23l20 10 20-10M4 33l20 10 20-10" /></svg></span><div><h3>Lưu trữ tập trung</h3><p>Quản lý tài liệu nội bộ khoa học,<br className="hub-desktop-break" /> dễ tìm, dễ sử dụng.</p></div></article>
      <article className="hub-feature hub-intelligence"><span className="hub-feature-icon"><Sparkle /></span><div><h3>Hỏi đáp thông minh</h3><p>Đặt câu hỏi bằng ngôn ngữ tự nhiên<br className="hub-desktop-break" /> và nhận câu trả lời kèm nguồn tham chiếu.</p></div></article>
      <article className="hub-feature hub-efficiency" id="hieu-qua"><span className="hub-feature-icon"><svg viewBox="0 0 48 48" fill="currentColor" aria-hidden="true"><rect x="5" y="29" width="8" height="14" rx="2" opacity=".65" /><rect x="20" y="18" width="8" height="25" rx="2" opacity=".8" /><rect x="35" y="6" width="8" height="37" rx="2" /></svg></span><div><h3>Theo dõi &amp; hiệu quả</h3><p>Khai thác tri thức có nguồn tham chiếu,<br className="hub-desktop-break" /> hỗ trợ công việc hằng ngày.</p></div></article>
    </section>
  </main>;
}
