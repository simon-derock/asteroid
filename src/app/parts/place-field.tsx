import { type KeyboardEvent, useEffect, useId, useState } from "react";
import type { PlaceChoice } from "../../present/contract.ts";
import { useUi } from "../ui.tsx";

/** Finds a town while typing. The list opens in the page, so it never covers other controls. */
export function PlaceField({
  label,
  value,
  onChange,
}: {
  readonly label: string;
  readonly value: PlaceChoice | undefined;
  onChange(place: PlaceChoice | undefined): void;
}) {
  const { words, engine } = useUi();
  const id = useId();
  const [text, setText] = useState(value?.name ?? "");
  const [shown, setShown] = useState(value);
  const [found, setFound] = useState<readonly PlaceChoice[]>();
  const [active, setActive] = useState(0);
  if (value !== shown) {
    setShown(value);
    if (value) setText(value.name);
  }

  const wanted = value && text === value.name ? "" : text.trim();
  useEffect(() => {
    if (!wanted) {
      setFound(undefined);
      return;
    }
    let current = true;
    const timer = setTimeout(() => {
      engine.findPlaces(wanted).then(
        (places) => {
          if (!current) return;
          setFound(places);
          setActive(0);
        },
        () => current && setFound([]),
      );
    }, 120);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [wanted, engine]);

  const choose = (place: PlaceChoice): void => {
    setShown(place);
    setText(place.name);
    setFound(undefined);
    onChange(place);
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (!found?.length) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step) {
      event.preventDefault();
      setActive((active + step + found.length) % found.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const place = found[active];
      if (place) choose(place);
    } else if (event.key === "Escape") {
      setText(value?.name ?? "");
    }
  };

  const open = found !== undefined && found.length > 0;
  return (
    <div className="field place">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        type="text"
        role="combobox"
        autoComplete="off"
        spellCheck={false}
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        aria-describedby={`${id}-hint`}
        lang={value && text === value.name ? value.nameLanguage : undefined}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (value && e.target.value !== value.name) onChange(undefined);
        }}
        onKeyDown={onKeyDown}
      />
      <p className="field-hint" id={`${id}-hint`}>
        {value && text === value.name ? value.detail : words.field.placeHint}
      </p>
      <div role="status" className={found?.length === 0 ? "field-note" : "unseen"}>
        {found && (found.length ? words.field.placesFound(found.length) : words.field.noPlace)}
      </div>
      <div className="place-list" id={`${id}-list`} role="listbox" aria-label={label}>
        {found?.map((place, index) => (
          // The input keeps the focus and handles the keys, as the combobox pattern asks.
          // biome-ignore lint/a11y/useKeyWithClickEvents: the keys are handled by the input
          <div
            key={place.id}
            id={`${id}-${index}`}
            role="option"
            tabIndex={-1}
            aria-selected={index === active}
            className="place-option"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => choose(place)}
          >
            <strong lang={place.nameLanguage}>{place.name}</strong>
            <span>{place.detail}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
