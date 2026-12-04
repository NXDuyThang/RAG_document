import crypto from "crypto";
import type { DocumentSummaryGenerator } from "./DocumentSummaryGenerator";
import { SemanticConverter } from "./SemanticConverter";
import type { SummaryRepository } from "./types";

/** Durable summary backlog stays independent of extraction/indexing and READY. */
export class DocumentSummaryService {
  constructor(
    private readonly repository: SummaryRepository,
    private readonly generator: DocumentSummaryGenerator,
    private readonly config: { leaseMs: number; maxRecoveries: number },
    private readonly log: (event: Record<string, unknown>) => void = () => undefined,
  ) {}

  async recoverOnStartup(): Promise<void> {
    if (this.generator.isEnabled()) await this.repository.failExhaustedSummaries(this.config.maxRecoveries + 1);
  }

  async pendingDocumentIds(): Promise<string[]> {
    return this.generator.isEnabled() ? this.repository.listPendingSummaryIds() : [];
  }

  async process(documentId: string): Promise<void> {
    if (!this.generator.isEnabled()) return;
    const claim = await this.repository.claimSummary(documentId, crypto.randomUUID(), new Date(Date.now() + this.config.leaseMs), this.config.maxRecoveries + 1);
    if (!claim) return;
    const startedAt = Date.now();
    let lost = false;
    let renewing: Promise<void> | undefined;
    const renew = async () => {
      if (renewing) return renewing;
      renewing = (async () => {
        if (!await this.repository.renewSummaryLease(claim, new Date(Date.now() + this.config.leaseMs))) lost = true;
      })();
      try { await renewing; } catch { lost = true; } finally { renewing = undefined; }
    };
    const timer = setInterval(() => { void renew(); }, Math.max(1, Math.floor(this.config.leaseMs / 3)));
    timer.unref();
    try {
      const content = await this.repository.getStructuredDocument(documentId);
      await renew();
      if (lost) return;
      // Edits can change canonical content before the document's status is updated.
      const current = content && (content.revision ?? 0) === (claim.document.content_revision ?? 0);
      const summary = current
        ? await this.generator.generate(claim.document.title, new SemanticConverter().convert(content).map((chunk) => chunk.text), content.revision ?? 0)
        : { status: "FAILED" as const, error: { code: "SUMMARY_SOURCE_CHANGED", message: "Nội dung tài liệu không còn khớp với phiên bản đang tóm tắt" }, updatedAt: new Date() };
      if (renewing) await renewing.catch(() => undefined);
      if (lost) return;
      const saved = await this.repository.completeSummary(claim, summary);
      this.log({ event: "document_summary_completed", document_id: documentId, duration_ms: Date.now() - startedAt, summary_status: summary.status, saved, ...(summary.status === "FAILED" ? { error_code: summary.error.code } : {}) });
    } catch {
      // Leave the persisted lease for bounded recovery after transient DB failures.
      this.log({ event: "document_summary_worker_failed", document_id: documentId, duration_ms: Date.now() - startedAt });
    } finally {
      clearInterval(timer);
      if (renewing) await renewing.catch(() => undefined);
    }
  }
}
