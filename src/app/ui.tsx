import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";
import type { Engine, Language } from "../present/contract.ts";
import type { Terms } from "../present/terms.ts";
import { source } from "./engine.ts";
import { type Words, wordsIn } from "./words/index.ts";

export interface Ui {
  readonly language: Language;
  readonly words: Words;
  readonly terms: Terms;
  readonly engine: Engine;
}

const Context = createContext<Ui | undefined>(undefined);

export function UiProvider({
  language,
  children,
}: {
  readonly language: Language;
  readonly children: ReactNode;
}) {
  const ui: Ui = {
    language,
    words: wordsIn(language),
    terms: source.terms(language),
    engine: source.engine,
  };
  return <Context value={ui}>{children}</Context>;
}

export function useUi(): Ui {
  const ui = useContext(Context);
  if (!ui) throw new Error("useUi needs a UiProvider");
  return ui;
}

export interface Answer<T> {
  readonly value: T | undefined;
  readonly failed: boolean;
  retry(): void;
}

/**
 * Asks the engine again whenever `key` changes, and drops answers that arrive too late.
 * `key` must hold everything the question depends on. Without a key nothing is asked.
 */
export function useAnswer<T>(key: string | undefined, ask: () => Promise<T>): Answer<T> {
  const { language } = useUi();
  const [attempt, setAttempt] = useState(0);
  const [answer, setAnswer] = useState<{ key: string; value?: T; failed: boolean }>();
  const full = key === undefined ? undefined : `${language} ${attempt} ${key}`;

  // `key` stands for everything `ask` closes over.
  useEffect(() => {
    if (full === undefined) return;
    let current = true;
    ask().then(
      (value) => current && setAnswer({ key: full, value, failed: false }),
      () => current && setAnswer({ key: full, failed: true }),
    );
    return () => {
      current = false;
    };
  }, [full]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const fresh = answer?.key === full ? answer : undefined;
  return { value: fresh?.value, failed: fresh?.failed ?? false, retry };
}
