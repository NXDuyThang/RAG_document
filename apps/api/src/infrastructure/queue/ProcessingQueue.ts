export interface ProcessingJob {
  documentId: string;
}

export type ProcessingJobHandler = (job: ProcessingJob) => Promise<void>;

export interface ProcessingQueue {
  enqueue(job: ProcessingJob): Promise<void>;
  registerHandler(handler: ProcessingJobHandler): void;
  depth(): number;
}
