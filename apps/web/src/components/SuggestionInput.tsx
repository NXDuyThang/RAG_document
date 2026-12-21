"use client";

import { useEffect, useRef, useState, type ComponentPropsWithoutRef } from "react";

type SuggestionInputProps = Pick<ComponentPropsWithoutRef<"input">, "name" | "placeholder" | "required" | "maxLength"> & {
  id: string;
  options: readonly string[];
};

export default function SuggestionInput({ id, options, ...inputProps }: SuggestionInputProps) {
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  const listId = `${id}-options`;
  const normalizedQuery = query?.trim().toLocaleLowerCase("vi");
  const matches = query === null ? [] : options.filter((option) => option.toLocaleLowerCase("vi").includes(normalizedQuery ?? ""));
  const activeId = matches[activeIndex] === undefined ? undefined : `${listId}-${activeIndex}`;
  const expanded = query !== null;

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [activeId]);

  function close() {
    setQuery(null);
    setActiveIndex(-1);
  }

  function choose(option: string) {
    if (input.current) {
      input.current.value = option;
      input.current.dispatchEvent(new Event("input", { bubbles: true }));
    }
    close();
  }

  return (
    <div className="suggestion-input">
      <div className="suggestion-input-control">
        <input
          {...inputProps}
          id={id}
          ref={input}
          role="combobox"
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={expanded ? listId : undefined}
          aria-activedescendant={activeId}
          onClick={() => { if (!expanded) setQuery(""); }}
          onChange={(event) => { setQuery(event.currentTarget.value); setActiveIndex(-1); }}
          onBlur={close}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.ctrlKey || event.metaKey || event.shiftKey) return;
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              const down = event.key === "ArrowDown";
              event.preventDefault();
              if (!expanded) setQuery("");
              const count = expanded ? matches.length : options.length;
              if (!count) return;
              const nextIndex = activeIndex < 0 ? (down ? 0 : count - 1) : activeIndex + (down ? 1 : -1);
              setActiveIndex(Math.max(0, Math.min(nextIndex, count - 1)));
            } else if (event.key === "Escape" && expanded) {
              event.preventDefault();
              close();
            } else if (event.key === "Enter" && matches[activeIndex] !== undefined) {
              event.preventDefault();
              choose(matches[activeIndex]);
            }
          }}
        />
        <button
          type="button"
          className="suggestion-input-toggle"
          aria-label={expanded ? "Đóng danh sách gợi ý" : "Mở danh sách gợi ý"}
          tabIndex={-1}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => { input.current?.focus(); if (expanded) close(); else setQuery(""); }}
        ><span aria-hidden="true" /></button>
      </div>
      {expanded && (
        <div className="suggestion-input-menu">
          <ul id={listId} role="listbox" aria-labelledby={`${id}-label`}>
            {matches.map((option, index) => (
              <li
                key={index}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === activeIndex}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(option)}
              >{option}</li>
            ))}
          </ul>
          {!matches.length && <div className="suggestion-input-empty" role="status">Không có gợi ý phù hợp.</div>}
        </div>
      )}
    </div>
  );
}
