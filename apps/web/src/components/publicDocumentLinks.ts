import type { PublicDocumentResponse, RelationType } from "@document-rag/contracts";

type PublicRelation = PublicDocumentResponse["data"]["relations"][number];

const relationLabels: Record<RelationType, string> = {
  REFERENCES: "Tham chiếu",
  ATTACHMENT: "Tài liệu đính kèm",
  REPLACES: "Thay thế",
  RELATED: "Tài liệu liên quan",
};

const escapeHtml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escapeAttribute = (value: string) => escapeHtml(value).replace(/"/g, "&quot;");

function tooltip(relation: PublicRelation) {
  const relationLabel = relationLabels[relation.relation_type] ?? relation.relation_type;
  const summary = relation.summary ? `<span class="public-inline-document-summary">${escapeHtml(relation.summary)}</span>` : "";
  const detailItems = [
    relation.file_type ? ["Định dạng", relation.file_type] : null,
    relation.version ? ["Phiên bản", relation.version] : null,
    relation.updated_at ? ["Cập nhật", new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" }).format(new Date(relation.updated_at))] : null,
  ].filter((item): item is string[] => Boolean(item));
  const details = detailItems.length > 0 ? `<span class="public-inline-document-details">${detailItems.map(([label, value]) => `<span><small>${escapeHtml(label!)}</small><b>${escapeHtml(value!)}</b></span>`).join("")}</span>` : "";
  return {
    label: `Mở ${relation.title}`,
    html: `<span class="public-inline-document-tooltip" role="tooltip" aria-hidden="true"><span class="public-inline-document-kind">${escapeHtml(relationLabel)}</span><strong>${escapeHtml(relation.title)}</strong>${summary}${details}</span>`,
  };
}

export function linkedPublicDocumentHtml(value: string, relations: PublicRelation[]) {
  let html = escapeHtml(value);
  const replacements: string[] = [];
  for (const relation of relations) {
    if (relation.requires_login || !relation.match_text) continue;
    const href = relation.target_url ?? (relation.short_code ? `/s/${relation.short_code}${relation.target_element_id ? `?focus=${encodeURIComponent(relation.target_element_id)}` : ""}` : "");
    if (!href) continue;
    const match = escapeHtml(relation.match_text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(${match.replace(/\s+/g, "\\s*")})`, "gi");
    const external = relation.target_url ? ' target="_blank" rel="noopener noreferrer"' : "";
    const card = tooltip(relation);
    html = html.replace(regex, (matched) => {
      const index = replacements.length;
      replacements.push(`<a class="public-inline-document-link" href="${escapeAttribute(href)}" aria-label="${escapeAttribute(card.label)}"${external}>${matched}${card.html}</a>`);
      return `\uE000${index}\uE001`;
    });
  }
  return html.replace(/\uE000(\d+)\uE001/g, (_token, index: string) => replacements[Number(index)] ?? "");
}
