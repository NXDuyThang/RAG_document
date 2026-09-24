import PublicDocumentView from "../../../components/PublicDocumentView";

export default function ShortPublicDocumentPage({ params }: { params: { shareToken: string } }) {
  return <PublicDocumentView shareToken={params.shareToken} />;
}
