import React, { useId } from "react";

interface OnlyNewSwitchProps {
  isOn: boolean;
  onChange: (isOn: boolean) => void;
  hasMarked: boolean;
  /** Where to mark countries, seen from here. */
  markWhere?: string;
}

export function OnlyNewSwitch({
  isOn,
  onChange,
  hasMarked,
  markWhere = "in Profile, under Been there",
}: OnlyNewSwitchProps) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <h3 id={id} className="t-title-3">
          Only new places
        </h3>
        <p id={`${id}-hint`} className="t-footnote t-secondary">
          {hasMarked
            ? "Leaves out countries you have been to."
            : `Mark countries ${markWhere}. Until then this changes nothing.`}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={isOn}
        aria-labelledby={id}
        aria-describedby={`${id}-hint`}
        onClick={() => onChange(!isOn)}
        className="apple-switch"
      />
    </div>
  );
}
