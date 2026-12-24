"use client";

import React, { useState } from "react";
import { ChevronRight, ImageDown } from "lucide-react";
import { ImportTrips } from "@/components/ImportTrips";
import { OnlyNewSwitch } from "@/components/OnlyNewSwitch";
import {
  COUNTRY_CODES,
  COUNTRY_REGIONS,
  countryName,
  searchCountries,
} from "@/data/countries";
import { savePoster } from "@/lib/poster/travelPoster";
import type { BeenThere } from "@/lib/preferences/storage";

interface BeenThereViewProps {
  beenThere: BeenThere;
  onToggle: (code: string) => void;
  onSetOnlyNew: (onlyNew: boolean) => void;
}

const byName = (codes: string[]) =>
  [...codes].sort((a, b) => countryName(a).localeCompare(countryName(b), "en"));

function CountryList({
  codes,
  marked,
  onToggle,
}: {
  codes: string[];
  marked: Set<string>;
  onToggle: (code: string) => void;
}) {
  return (
    <ul className="grid gap-x-5 min-[640px]:grid-cols-2 min-[1080px]:grid-cols-3">
      {codes.map((code) => (
        <li key={code} className="border-b border-[var(--separator)]">
          <label className="flex min-h-[44px] cursor-pointer items-center gap-3 py-2">
            <input
              type="checkbox"
              checked={marked.has(code)}
              onChange={() => onToggle(code)}
              className="h-5 w-5 shrink-0 scroll-mb-24 accent-[var(--accent-fill)]"
            />
            <span className={`t-body ${marked.has(code) ? "font-bold" : ""}`}>
              {countryName(code)}
            </span>
          </label>
        </li>
      ))}
    </ul>
  );
}

export function BeenThereView({ beenThere, onToggle, onSetOnlyNew }: BeenThereViewProps) {
  const [query, setQuery] = useState("");
  /** What was marked when "Marked" was chosen. Unmarking there keeps the row. */
  const [markedView, setMarkedView] = useState<string[] | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  const { countries, onlyNew } = beenThere;
  const marked = new Set(countries);
  const isSearching = query.trim() !== "";
  const found = isSearching ? searchCountries(query) : [];

  const saveImage = async () => {
    if (countries.length === 0 || isSaving) return;
    setIsSaving(true);
    setHasFailed(false);
    try {
      await savePoster(countries);
    } catch {
      setHasFailed(true);
    }
    setIsSaving(false);
  };

  return (
    <section aria-label="Been there" className="space-y-5">
      <div>
        <h2 className="t-title-1">Been there</h2>
        <p role="status" className="t-headline tabular-nums">
          {countries.length} of {COUNTRY_CODES.length} countries and territories
        </p>
        <p className="t-footnote t-secondary">
          Your list stays on this device. Only if you set up live AI search does it learn which countries to leave out.
        </p>
      </div>

      <OnlyNewSwitch
        isOn={onlyNew}
        onChange={onSetOnlyNew}
        hasMarked={countries.length > 0}
        markWhere="below"
      />

      <div className="space-y-5 min-[1080px]:grid min-[1080px]:grid-cols-2 min-[1080px]:items-start min-[1080px]:gap-4 min-[1080px]:space-y-0">
      <div>
        <button
          type="button"
          onClick={() => void saveImage()}
          // Not `disabled`: that would drop the keyboard focus while saving.
          aria-disabled={countries.length === 0 || isSaving}
          className="apple-btn apple-btn--prominent w-full aria-disabled:opacity-40 aria-disabled:cursor-default"
        >
          <ImageDown className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
          Save as image
        </button>
        {countries.length === 0 && (
          <p className="mt-1 t-footnote t-secondary">Mark a country first.</p>
        )}
        {hasFailed && (
          <p role="alert" className="mt-1 t-footnote font-semibold text-[var(--red-text)]">
            The image could not be saved. Please try again.
          </p>
        )}
      </div>

      <ImportTrips marked={marked} onMark={(codes) => codes.forEach(onToggle)} />
      </div>

      <div className="space-y-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search countries and territories"
          aria-label="Search countries and territories"
          autoComplete="off"
          className="min-h-[48px] w-full rounded-[var(--radius-sm)] px-3 t-body placeholder:text-[var(--placeholder)]"
          style={{ background: "var(--bg-cell)", color: "var(--label)" }}
        />
        {!isSearching && (
          <div className="apple-segmented w-full" role="group" aria-label="Which to list">
            <button
              type="button"
              aria-pressed={markedView === null}
              onClick={() => setMarkedView(null)}
              className="apple-segmented-btn flex-1"
            >
              All
            </button>
            <button
              type="button"
              aria-pressed={markedView !== null}
              onClick={() => setMarkedView(byName(countries))}
              className="apple-segmented-btn flex-1 tabular-nums"
            >
              Marked {countries.length}
            </button>
          </div>
        )}
      </div>

      {isSearching ? (
        <div>
          <p role="status" className="visually-hidden">
            {found.length} found
          </p>
          {found.length === 0 && <p className="t-body">Nothing by that name.</p>}
          <CountryList codes={found} marked={marked} onToggle={onToggle} />
        </div>
      ) : markedView ? (
        markedView.length === 0 ? (
          <p className="t-body">Nothing marked yet.</p>
        ) : (
          <CountryList codes={markedView} marked={marked} onToggle={onToggle} />
        )
      ) : (
        <div>
          {COUNTRY_REGIONS.map((region) => {
            const count = region.codes.filter((code) => marked.has(code)).length;
            return (
              <details key={region.name} className="group border-b border-[var(--separator)]">
                <summary className="flex min-h-[52px] scroll-mb-24 cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
                  <ChevronRight
                    className="h-5 w-5 shrink-0 group-open:rotate-90"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                  <h3 className="t-headline flex-1">{region.name}</h3>
                  <span className="t-subhead t-secondary tabular-nums">
                    {count > 0 ? `${count} of ${region.codes.length}` : region.codes.length}
                  </span>
                </summary>
                <div className="pb-3 pl-7">
                  <CountryList codes={byName(region.codes)} marked={marked} onToggle={onToggle} />
                </div>
              </details>
            );
          })}
        </div>
      )}
    </section>
  );
}
