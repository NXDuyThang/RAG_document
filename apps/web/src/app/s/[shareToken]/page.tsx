import PublicDocumentView from "../../../components/PublicDocumentView";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Tài liệu được chia sẻ | AI Knowledge Hub",
  referrer: "no-referrer",
  robots: { index: false, follow: false, nocache: true },
};

export default function ShortPublicDocumentPage({ params }: { params: { shareToken: string } }) {
  return <PublicDocumentView shareToken={params.shareToken} />;
}
