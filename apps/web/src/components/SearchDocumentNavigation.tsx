"use client";

import { useEffect, useState } from "react";
import { searchHighlightTerms } from "./HighlightedText";
import { citationTextRange } from "./pdfReadingLinks";

export interface SearchNavigationItem {
  documentId: string;
  pageNumber: number | null;
  elementIds: string[];
  highlight: string;
  citation?: string;
  version?: string;
}

interface StoredSearchNavigation {
  items: SearchNavigationItem[];
}

const storagePrefix = "document-search-navigation:";

export function storeSearchNavigation(items: SearchNavigationItem[]) {
  const contextId = crypto.randomUUID();
  sessionStorage.setItem(`${storagePrefix}${contextId}`, JSON.stringify({ items } satisfies StoredSearchNavigation));
  return contextId;
}

function readSearchNavigation(contextId: string | null, requestedIndex: string | null) {
  if (!contextId || !requestedIndex || !/^\d+$/u.test(requestedIndex)) return null;
  try {
    const stored = JSON.parse(sessionStorage.getItem(`${storagePrefix}${contextId}`) ?? "null") as StoredSearchNavigation | null;
    const index = Number(requestedIndex);
    if (!stored || !Array.isArray(stored.items) || index < 0 || index >= stored.items.length) return null;
    return { contextId, items: stored.items, index };
  } catch {
    return null;
  }
}

function findSourceTarget(item: SearchNavigationItem) {
  const candidates = Array.from(document.querySelectorAll<HTMLElement>("[data-source-element-ids]"));
  const sourceElements = candidates.filter((candidate) => {
    const ids = candidate.dataset.sourceElementIds?.split(" ") ?? [];
    return item.elementIds.some((id) => ids.includes(id));
  });
  const pageElement = item.pageNumber
    ? document.querySelector<HTMLElement>(`[data-source-page="${item.pageNumber}"]`)
    : null;
  const contentElement = document.querySelector<HTMLElement>("[data-search-document-content]");
  const highlightedSource = sourceElements
    .map((element) => element.querySelector<HTMLElement>("mark[data-search-highlight]"))
    .find(Boolean);
  const target = sourceElements[0] ?? pageElement ?? contentElement;
  return highlightedSource ?? target?.querySelector<HTMLElement>("mark[data-search-highlight]") ?? target;
}

export function highlightSearchPhrase(html: string, phrase: string) {
  const terms = searchHighlightTerms(phrase);
  if (!terms.length) return html;
  const pattern = terms.map((term) => term.split(/\s+/u)
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("\\s+"))
    .sort((left, right) => right.length - left.length)
    .join("|");
  const regex = new RegExp(pattern, "giu");
  return html
    .split(/(<[^>]+>|&(?:#\d+|#x[a-f0-9]+|[a-z]+);)/giu)
    .map((part) => part.startsWith("<") || part.startsWith("&")
      ? part
      : part.replace(regex, (match) => `<mark data-search-highlight style="background:#fde047;color:#422006;padding:0 2px;border-radius:2px">${match}</mark>`))
    .join("");
}

export function useSearchDocumentNavigation(documentId: string, contentReady: boolean, currentVersion?: string | null) {
  const [navigation, setNavigation] = useState<ReturnType<typeof readSearchNavigation>>(null);
  const item = navigation?.items[navigation.index];
  const activeItem = item?.documentId === documentId && (!item.version || item.version === currentVersion) ? item : null;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setNavigation(readSearchNavigation(params.get("searchContext"), params.get("match")));
  }, [documentId]);

  useEffect(() => {
    if (!contentReady || !activeItem || activeItem.documentId !== documentId) return;
    const frame = requestAnimationFrame(() => {
      const target = findSourceTarget(activeItem);
      target?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [activeItem, contentReady, documentId]);

  useEffect(() => {
    if (!contentReady || !activeItem?.citation || !CSS.highlights || typeof Highlight === "undefined") return;
    const apply = () => {
      CSS.highlights.delete("document-citation");
      const content = document.querySelector<HTMLElement>("[data-search-document-content]");
      if (!content || content.classList.contains("source-paged-reader")) return;
      const expectedPage = activeItem.pageNumber;
      const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          const parent = node.parentElement;
          if (!parent || parent.closest("button, nav, .document-reading-toolbar, .document-reading-description")) return NodeFilter.FILTER_REJECT;
          const page = parent.closest<HTMLElement>("[data-source-page]")?.dataset.sourcePage;
          return expectedPage && page && Number(page) !== expectedPage ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
        },
      });
      const nodes: { node: Node; start: number; end: number }[] = [];
      let text = "", node: Node | null;
      while ((node = walker.nextNode())) {
        const start = text.length;
        text += (node.textContent ?? "") + " ";
        nodes.push({ node, start, end: text.length - 1 });
      }
      const match = citationTextRange(text, activeItem.citation!);
      if (!match) return;
      const first = nodes.find(entry => entry.start <= match.start && match.start < entry.end);
      const last = nodes.find(entry => entry.start < match.end && match.end <= entry.end);
      if (!first || !last) return;
      const range = document.createRange();
      range.setStart(first.node, match.start - first.start);
      range.setEnd(last.node, match.end - last.start);
      CSS.highlights.set("document-citation", new Highlight(range));
    };
    apply();
    const observer = new MutationObserver(apply);
    const root = document.querySelector("#workspace-content") ?? document.querySelector("main");
    if (root) observer.observe(root, { childList: true, subtree: true, characterData: true });
    return () => { observer.disconnect(); CSS.highlights.delete("document-citation"); };
  }, [activeItem, contentReady]);

  return { activeItem };
}
