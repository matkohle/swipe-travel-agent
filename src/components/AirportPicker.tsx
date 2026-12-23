"use client";

import React, { useId, useMemo, useRef, useState } from "react";
import { Check, MapPin, Search, X } from "lucide-react";
import { AIRPORTS, isCityName, searchAirports, type AirportOption } from "@/lib/constants/airports";

interface AirportPickerProps {
  /** Selected airport. Undefined shows an empty field. */
  value?: { city: string; iata: string };
  onChange: (airport: AirportOption) => void;
  /** Describes the field for screen readers, e.g. "Departure city or airport code". */
  label: string;
  /** Airport codes offered as one-tap chips. */
  quickPicks?: string[];
  /** Opens the list and puts the cursor in the field straight away. */
  isInitiallyOpen?: boolean;
}

const formatAirport = (airport?: { city: string; iata: string }) =>
  airport ? `${airport.city} (${airport.iata})` : "";

export function AirportPicker({
  value,
  onChange,
  label,
  quickPicks = [],
  isInitiallyOpen = false,
}: AirportPickerProps) {
  const listboxId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isOpen, setIsOpen] = useState(isInitiallyOpen);
  const [query, setQuery] = useState("");
  /** The match that Enter picks. */
  const [activeIndex, setActiveIndex] = useState(0);

  const suggestions = useMemo(() => searchAirports(query.trim(), 7), [query]);
  const quickOptions = quickPicks.flatMap(
    (iata) => AIRPORTS.find((airport) => airport.iata === iata) ?? []
  );
  const text = isOpen ? query : formatAirport(value);

  const open = () => {
    setQuery("");
    setActiveIndex(0);
    setIsOpen(true);
  };
  const optionId = (index: number) => `${listboxId}-${index}`;
  const moveTo = (index: number) => {
    setActiveIndex(index);
    document.getElementById(optionId(index))?.scrollIntoView({ block: "nearest" });
  };
  /** Text without a chosen airport. A form must not go on with the one from before. */
  const isUnresolved = isOpen && query.trim() !== "";
  /** Someone who typed a city and goes on to the next field meant the best match. */
  const leave = () => {
    const [best] = suggestions;
    if (isUnresolved && best && isCityName(best, query)) select(best);
    else if (!isUnresolved) setIsOpen(false);
  };
  const select = (airport: AirportOption) => {
    onChange(airport);
    setIsOpen(false);
  };

  return (
    <div>
      <div
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            if (isInitiallyOpen) setIsOpen(false);
            else leave();
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape" && isOpen) {
            // Close only the list, not a sheet around it.
            e.preventDefault();
            e.stopPropagation();
            setIsOpen(false);
          }
        }}
      >
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 t-secondary"
            strokeWidth={1.85}
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="text"
            autoFocus={isInitiallyOpen}
            role="combobox"
            aria-expanded={isOpen}
            aria-controls={listboxId}
            aria-autocomplete="list"
            aria-label={label}
            autoComplete="off"
            value={text}
            onFocus={() => !isUnresolved && open()}
            data-unresolved={isUnresolved || undefined}
            aria-invalid={(isUnresolved && suggestions.length === 0) || undefined}
            aria-activedescendant={
              isOpen && suggestions[activeIndex] ? optionId(activeIndex) : undefined
            }
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                // Never submit a form around it with the city from before.
                e.preventDefault();
                const match = suggestions[activeIndex];
                if (isOpen && match) select(match);
              } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                if (!isOpen) return open();
                const step = e.key === "ArrowDown" ? 1 : -1;
                const count = suggestions.length;
                if (count > 0) moveTo((activeIndex + step + count) % count);
              }
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
              setIsOpen(true);
            }}
            placeholder="City or airport code"
            className="w-full min-h-[44px] rounded-[var(--radius-sm)] pl-10 pr-10 t-body"
            style={{ background: "var(--fill-2)", color: "var(--label)" }}
          />
          {text && (
            <button
              type="button"
              onClick={() => {
                open();
                inputRef.current?.focus();
              }}
              aria-label={`Clear: ${label}`}
              className="absolute right-0 top-1/2 -translate-y-1/2 flex h-[44px] w-[44px] items-center justify-center rounded-[var(--radius-sm)] cursor-pointer"
              style={{ color: "var(--label-2)" }}
            >
              <X className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            </button>
          )}
        </div>

        {isOpen && (
          <div
            id={listboxId}
            role="listbox"
            aria-label={`Matching airports: ${label}`}
            className="mt-2.5 max-h-[240px] overflow-y-auto rounded-[var(--radius-lg)]"
            style={{
              background: "var(--bg-grouped)",
              border: "1px solid var(--separator)",
            }}
          >
            {suggestions.length === 0 ? (
              <div className="px-4 py-3 t-subhead t-secondary">
                No airport found for that. Try a bigger city nearby.
              </div>
            ) : (
              suggestions.map((airport, index) => {
                const selected = airport.iata === value?.iata;
                return (
                  <button
                    key={airport.iata}
                    id={optionId(index)}
                    type="button"
                    role="option"
                    tabIndex={-1}
                    aria-selected={selected}
                    onClick={() => select(airport)}
                    className="flex min-h-[44px] w-full items-center justify-between gap-3 px-3.5 py-2 text-left transition-colors cursor-pointer"
                    style={{
                      borderTop:
                        index > 0 ? "1px solid var(--separator)" : "none",
                      background: index === activeIndex ? "var(--fill-2)" : "transparent",
                      color: "var(--label)",
                    }}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <MapPin
                        className="h-4 w-4 shrink-0 t-secondary"
                        strokeWidth={1.85}
                        aria-hidden="true"
                      />
                      <span className="min-w-0">
                        <span className="t-subhead font-medium block truncate">
                          {airport.city}
                        </span>
                        <span className="t-caption-1 t-secondary block truncate">
                          {airport.country}
                        </span>
                      </span>
                    </span>
                    <span className="flex items-center gap-2 shrink-0">
                      <span
                        className="t-caption-1 tabular-nums font-semibold rounded-[var(--radius-sm)] px-2 py-1"
                        style={{
                          background: "var(--bg-cell)",
                          color: "var(--accent-text)",
                          border: "1px solid var(--separator)",
                        }}
                      >
                        {airport.iata}
                      </span>
                      {selected && (
                        <Check
                          className="h-4 w-4"
                          style={{ color: "var(--accent-text)" }}
                          strokeWidth={2.4}
                          aria-hidden="true"
                        />
                      )}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      {!isOpen && quickOptions.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {quickOptions.map((quick) => {
            const isSelected = value?.iata === quick.iata;
            return (
              <button
                key={quick.iata}
                type="button"
                aria-pressed={isSelected}
                onClick={() => select(quick)}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-3.5 py-2 t-caption-1 font-medium transition-colors cursor-pointer"
                style={{
                  background: isSelected ? "var(--accent-fill)" : "var(--fill-2)",
                  color: isSelected ? "#ffffff" : "var(--label)",
                }}
              >
                {isSelected && (
                  <Check
                    className="h-3.5 w-3.5 shrink-0"
                    strokeWidth={2.5}
                    aria-hidden="true"
                  />
                )}
                <span>
                  {quick.city} · {quick.iata}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
