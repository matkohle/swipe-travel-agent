"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { FileText } from "lucide-react";
import { countryName } from "@/data/countries";
import type { FoundCountry } from "@/lib/import/findCountries";
import {
  readImportFile,
  readImportText,
  type ImportProblem,
  type ImportResult,
} from "@/lib/import/readImport";

interface ImportTripsProps {
  marked: Set<string>;
  onMark: (codes: string[]) => void;
}

type Found = Extract<ImportResult, { problem: null }>;

const PROBLEMS: Record<ImportProblem, string> = {
  empty: "There is no text in it. Paste a booking or choose a file.",
  "too-large": "That is too large. The limit is 1 MB. Try a part of it.",
  "wrong-file": "Only .ics and .txt files work. For a PDF or an email, copy the text and paste it.",
  unreadable: "This file could not be read. It may be damaged or not a calendar.",
};

const countries = (count: number) => (count === 1 ? "1 country" : `${count} countries`);

function skippedText({ future, cancelled, undated }: Found["skipped"]): string | null {
  const parts = [
    future > 0 && `${future} in the future`,
    cancelled > 0 && `${cancelled} cancelled`,
    undated > 0 && `${undated} without a date`,
  ].filter(Boolean);
  return parts.length > 0 ? `Calendar events left out: ${parts.join(", ")}.` : null;
}

export function ImportTrips({ marked, onMark }: ImportTripsProps) {
  const id = useId();
  const [stage, setStage] = useState<"closed" | "input" | "review">("closed");
  const [text, setText] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [found, setFound] = useState<Found | null>(null);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [isDragging, setIsDragging] = useState(false);
  const [done, setDone] = useState("");

  const openRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const shownStage = useRef(stage);
  /** Goes up when a file that is still being read is no longer wanted. */
  const readId = useRef(0);

  useEffect(() => {
    if (shownStage.current === stage) return;
    shownStage.current = stage;
    (stage === "closed" ? openRef : headingRef).current?.focus();
  }, [stage]);

  const goTo = (next: typeof stage) => {
    readId.current++;
    setText("");
    setMessage(null);
    setFound(null);
    setStage(next);
  };

  const show = (result: ImportResult) => {
    if (result.problem) return setMessage(PROBLEMS[result.problem]);
    if (result.countries.length === 0) {
      const skipped = skippedText(result.skipped);
      return setMessage(`No country found.${skipped ? ` ${skipped}` : ""} You can mark countries below.`);
    }
    goTo("review");
    setFound(result);
    setChosen(
      new Set(
        result.countries
          .filter(({ code, isLikely }) => isLikely && !marked.has(code))
          .map(({ code }) => code)
      )
    );
  };

  const readFile = async (file: File | undefined) => {
    if (!file) return;
    setMessage(null);
    const current = ++readId.current;
    const result = await readImportFile(file, new Date());
    if (current === readId.current) show(result);
  };

  const toggle = (code: string) => {
    const next = new Set(chosen);
    if (!next.delete(code)) next.add(code);
    setChosen(next);
  };

  // The list below stays usable, so a country can be marked there in the meantime.
  const picked = [...chosen].filter((code) => !marked.has(code));

  const confirm = () => {
    if (picked.length === 0) return;
    onMark(picked);
    setDone(`${countries(picked.length)} marked.`);
    goTo("closed");
  };

  const fresh: FoundCountry[] = found?.countries.filter(({ code }) => !marked.has(code)) ?? [];
  const known = found?.countries.filter(({ code }) => marked.has(code)) ?? [];
  const skipped = found && skippedText(found.skipped);

  return (
    <div>
      {stage === "closed" && (
        <button
          ref={openRef}
          type="button"
          onClick={() => {
            setDone("");
            goTo("input");
          }}
          className="apple-btn apple-btn--tinted w-full"
        >
          <FileText className="h-5 w-5 shrink-0" strokeWidth={2.2} aria-hidden="true" />
          Fill it from a booking or calendar file
        </button>
      )}
      <p role="status" className={done ? "mt-1 t-footnote t-secondary" : "visually-hidden"}>
        {done}
      </p>

      {stage === "input" && (
        <section
          aria-labelledby={`${id}-title`}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIsDragging(false);
          }}
          onDrop={(e) => {
            setIsDragging(false);
            // Text dropped on the field goes into the field as usual.
            if (!e.dataTransfer.types.includes("Files")) return;
            e.preventDefault();
            void readFile(e.dataTransfer.files[0]);
          }}
          className={`space-y-3 border-2 p-3 ${
            isDragging ? "border-[var(--action)]" : "border-[var(--separator)]"
          }`}
        >
          <div>
            <h3 id={`${id}-title`} ref={headingRef} tabIndex={-1} className="t-title-3 outline-none">
              Fill from a booking
            </h3>
            <p className="t-footnote t-secondary">Read on this device. Nothing is uploaded.</p>
          </div>
          <div>
            <label htmlFor={`${id}-text`} className="t-subhead">
              Text of a booking confirmation
            </label>
            <textarea
              id={`${id}-text`}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setMessage(null);
              }}
              rows={5}
              // Some browsers send what is typed to a spelling service.
              spellCheck={false}
              autoComplete="off"
              autoCorrect="off"
              className="mt-1 block w-full resize-y rounded-[var(--radius-sm)] p-3 t-body"
              style={{ background: "var(--bg-cell)", color: "var(--label)" }}
            />
          </div>
          {message && (
            <p role="alert" className="t-footnote font-semibold text-[var(--red-text)]">
              {message}
            </p>
          )}
          <button
            type="button"
            onClick={() => show(readImportText(text, new Date()))}
            className="apple-btn apple-btn--prominent w-full"
          >
            Find countries
          </button>
          <div>
            <input
              ref={fileRef}
              type="file"
              accept=".ics,.ical,.txt,text/calendar,text/plain"
              hidden
              onChange={(e) => {
                void readFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="apple-btn apple-btn--outline w-full"
            >
              Choose a file
            </button>
            <p className="mt-1 t-footnote t-secondary">
              Or drop it here. A calendar file (.ics) or plain text (.txt), up to 1 MB.
            </p>
          </div>
          <button type="button" onClick={() => goTo("closed")} className="apple-btn apple-btn--plain w-full">
            Cancel
          </button>
        </section>
      )}

      {stage === "review" && found && (
        <section
          aria-labelledby={`${id}-title`}
          className="space-y-3 border-2 border-[var(--separator)] p-3"
        >
          <div>
            <h3 id={`${id}-title`} ref={headingRef} tabIndex={-1} className="t-title-3 outline-none">
              {fresh.length > 0 ? `${countries(fresh.length)} found` : "Nothing new found"}
            </h3>
            {fresh.length > 0 && (
              <p className="t-footnote t-secondary">
                Nothing is marked yet. Untick where you have not been or only changed planes.
              </p>
            )}
          </div>
          {fresh.length > 0 && (
            <ul>
              {fresh.map(({ code, evidence, isLikely }) => (
                <li key={code} className="border-b border-[var(--separator)]">
                  <label className="flex min-h-[44px] cursor-pointer items-center gap-3 py-2">
                    <input
                      type="checkbox"
                      checked={chosen.has(code)}
                      onChange={() => toggle(code)}
                      className="h-5 w-5 shrink-0 scroll-mb-24 accent-[var(--accent-fill)]"
                    />
                    <span className="min-w-0">
                      <span className={`block t-body ${chosen.has(code) ? "font-bold" : ""}`}>
                        {countryName(code)}
                      </span>
                      <span className="block t-footnote t-secondary [overflow-wrap:anywhere]">
                        {evidence.join(" · ")}
                        {!isLikely && " (may only be an address)"}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          {known.length > 0 && (
            <p className="t-footnote t-secondary">
              Already marked: {known.map(({ code }) => countryName(code)).join(", ")}.
            </p>
          )}
          {skipped && <p className="t-footnote t-secondary">{skipped}</p>}
          {fresh.length > 0 && (
            <button
              type="button"
              onClick={confirm}
              aria-disabled={picked.length === 0}
              className="apple-btn apple-btn--prominent w-full tabular-nums aria-disabled:opacity-40 aria-disabled:cursor-default"
            >
              {picked.length === 0 ? "Tick a country first" : `Mark ${countries(picked.length)}`}
            </button>
          )}
          <button type="button" onClick={() => goTo("input")} className="apple-btn apple-btn--outline w-full">
            Read another
          </button>
          <button type="button" onClick={() => goTo("closed")} className="apple-btn apple-btn--plain w-full">
            {fresh.length > 0 ? "Cancel" : "Close"}
          </button>
        </section>
      )}
    </div>
  );
}
