import PublicDocumentView from "../../../../components/PublicDocumentView";

export default function PublicDocumentPage({ params }: { params: { shareToken: string } }) {
  return <PublicDocumentView shareToken={params.shareToken} />;
}
