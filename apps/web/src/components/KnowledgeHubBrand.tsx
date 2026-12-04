import Link from "next/link";

/** Shared with the home page so public links use the same logo artwork. */
export function KnowledgeMark() {
  return <svg viewBox="0 0 48 48" fill="none" aria-hidden="true"><path d="m4 30 20 10 20-10v7L24 47 4 37Z" fill="#ff981b" /><path d="m4 20 20 10 20-10v7L24 37 4 27Z" fill="#1378ef" /><path d="m4 10 20-9 20 9-20 10Z" fill="#1985ff" /><path d="M4 13v5l20 10v-6Z" fill="#0757c7" /><path d="m27 22 17-8v5l-17 8Z" fill="#ffab28" /><path d="m24 9 2 1-2 1-2-1Z" fill="white" /></svg>;
}

export default function KnowledgeHubBrand() {
  return <Link className="knowledge-hub-brand" href="/" aria-label="AI Knowledge Hub — Trang chủ"><KnowledgeMark /><span><strong>AI Knowledge Hub</strong><small>Nền tảng tri thức nội bộ</small></span></Link>;
}
