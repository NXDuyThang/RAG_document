import PublicDocumentView from "../../../../components/PublicDocumentView";

export default async function PublicDocumentPage({ params }: { params: Promise<{ shareToken: string }> }) {
  return <PublicDocumentView shareToken={(await params).shareToken} />;
}
