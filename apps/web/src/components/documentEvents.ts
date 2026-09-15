"use client";

export const documentsChangedEvent = "documents-changed";

export function notifyDocumentsChanged() {
  window.dispatchEvent(new Event(documentsChangedEvent));
}
