import PublicDocumentView from "../../../components/PublicDocumentView";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Tài liệu được chia sẻ | AI Knowledge Hub",
  referrer: "no-referrer",
  robots: { index: false, follow: false, nocache: true },
};

export default async function ShortPublicDocumentPage({ params }: { params: Promise<{ shareToken: string }> }) {
  return <PublicDocumentView shareToken={(await params).shareToken} />;
}
