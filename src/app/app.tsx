import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { BirthInput, Language, PlaceChoice } from "../present/contract.ts";
import { AboutScreen } from "./about/about-screen.tsx";
import { BirthScreen } from "./birth/birth-screen.tsx";
import { BoardScreen } from "./board/board-screen.tsx";
import { CompareScreen } from "./compare/compare-screen.tsx";
import { DayScreen } from "./day/day-screen.tsx";
import { source } from "./engine.ts";
import { Choice } from "./parts/controls.tsx";
import { wallClock } from "./state/dates.ts";
import { FIRST_PLACE } from "./state/first-place.ts";
import type { Game } from "./state/game.ts";
import { fromLink, toLink } from "./state/link.ts";
import { spanFrom } from "./state/look.ts";
import {
  keepLanguage,
  keepPlace,
  keepTheme,
  readLanguage,
  readPlace,
  readTheme,
} from "./state/preferences.ts";
import { ADDRESS, type Route, type Screen, type Tab, useRoute } from "./state/route.ts";
import { type Comparing, NOTHING_TYPED } from "./state/slots.ts";
import { deviceStore } from "./state/storage.ts";
import { UiProvider, useAnswer, useUi } from "./ui.tsx";
import { type ThemeChoice, type Words, wordsIn } from "./words/index.ts";

const store = deviceStore();

/** Tells the app that a newer release is stored and waiting. */
export type KeepOffline = (news: {
  ready(): void;
  newRelease(use: () => void): void;
}) => Promise<void>;

export function App({ keepOffline }: { readonly keepOffline?: KeepOffline }) {
  const [language, setLanguage] = useState(() => readLanguage(store, navigator.languages));
  const [place, setPlace] = useState(() => readPlace(store) ?? FIRST_PLACE[language]);
  const [failed, setFailed] = useState(false);
  const [release, setRelease] = useState<() => void>();
  const words = wordsIn(language);

  const choosePlace = (next: PlaceChoice): void => {
    setPlace(next);
    keepPlace(store, next);
  };

  // The engine takes calls in order, so the screen can change at once and ask in the new language.
  const speak = useCallback(
    (next: Language) => source.engine.setLanguage(next).catch(() => setFailed(true)),
    [],
  );

  const changeLanguage = (): void => {
    const next = language === "ta" ? "en" : "ta";
    void speak(next);
    setLanguage(next);
    keepLanguage(store, next);
    if (place.id === FIRST_PLACE[next].id) {
      choosePlace(FIRST_PLACE[next]);
      return;
    }
    // Only the engine knows the name in the other language. Until it answers, the old one stays.
    source.engine.findPlaces(place.name).then(
      (found) => {
        const same = found.find((one) => one.id === place.id);
        if (!same) return;
        setPlace((now) => (now.id === same.id ? same : now));
        if (readPlace(store)?.id === same.id) keepPlace(store, same);
      },
      () => undefined,
    );
  };

  const begun = useRef(false);
  // A layout effect, because it runs before the screens below ask their first questions.
  useLayoutEffect(() => {
    if (begun.current) return;
    begun.current = true;
    // Storing everything would slow the first answer down on a slow connection, so it comes after.
    void speak(language).then(() =>
      keepOffline?.({ ready: () => undefined, newRelease: (use) => setRelease(() => use) }),
    );
  });

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = words.appName;
  }, [language, words]);

  if (failed) {
    return (
      <main className="opening" lang={language}>
        <p role="status">{words.notLoaded}</p>
        <button type="button" className="button" onClick={() => location.reload()}>
          {words.tryAgain}
        </button>
      </main>
    );
  }
  return (
    <UiProvider language={language}>
      {release && (
        <p className="notice">
          {words.newRelease}{" "}
          <button type="button" className="quiet" onClick={release}>
            {words.reload}
          </button>
        </p>
      )}
      <Screens place={place} onPlace={choosePlace} onLanguage={changeLanguage} />
    </UiProvider>
  );
}

function Screens({
  place,
  onPlace,
  onLanguage,
}: {
  readonly place: PlaceChoice;
  onPlace(place: PlaceChoice): void;
  onLanguage(): void;
}) {
  const { words } = useUi();
  const route = useRoute();
  const { screen, link } = route;
  const today = wallClock(Date.now(), place.zone).date;
  const [linkBroken, setLinkBroken] = useState(false);
  const [kept, setKept] = useState<
    Omit<Game, "look"> & { readonly look: Omit<Game["look"], "place"> }
  >(() => ({
    boards: [[]],
    shown: 0,
    waiting: false,
    look: { ...spanFrom(today, "year"), purpose: { kind: "any" } },
  }));
  const [lastVisit, setLastVisit] = useState<Route>();
  const [date, setDate] = useState(today);
  const [birth, setBirth] = useState<BirthInput>();
  const [comparing, setComparing] = useState<Comparing>(NOTHING_TYPED);

  // A link was opened, or pasted while the app was running.
  if (route !== lastVisit) {
    setLastVisit(route);
    if (link !== undefined && link !== toLink(kept.boards)) {
      const boards = fromLink(link);
      setLinkBroken(!boards);
      if (boards) setKept({ ...kept, boards, shown: 0, waiting: false });
    }
  }

  const game: Game = { ...kept, look: { ...kept.look, place } };
  const written = toLink(game.boards);

  // The address always holds the arrangement, so reloading or copying it keeps the board.
  // It is rewritten before the screen is painted, so it never overwrites a link opened after that.
  useLayoutEffect(() => {
    if (screen !== "board") return;
    const empty = written === toLink([[]]);
    history.replaceState(null, "", empty ? ADDRESS.board : `${ADDRESS.board}board/${written}`);
  }, [screen, written]);

  const onGame = (next: Game): void => {
    setLinkBroken(false);
    setKept(next);
    if (next.look.place.id !== place.id) onPlace(next.look.place);
  };

  const openDay = (next: string): void => {
    setDate(next);
    location.hash = ADDRESS.day;
    scrollTo(0, 0);
  };

  const screens: Readonly<Record<Screen, () => ReactNode>> = {
    board: () => (
      <BoardScreen
        game={game}
        today={today}
        linkBroken={linkBroken}
        onGame={onGame}
        onOpenDay={(window) => openDay(window.date)}
      />
    ),
    day: () => (
      <DayScreen place={place} date={date} today={today} onDate={setDate} onPlace={onPlace} />
    ),
    birth: () => <BirthScreen birth={birth} onBirth={setBirth} />,
    about: () => <AboutScreen />,
    compare: () => (
      <CompareScreen
        game={game}
        comparing={comparing}
        onGame={onGame}
        onComparing={setComparing}
        onOpenDay={openDay}
      />
    ),
  };

  return (
    <>
      <button type="button" className="skip" onClick={skipToContent}>
        {words.skipToContent}
      </button>
      <Header screen={screen} place={place} today={today} onLanguage={onLanguage} />
      <main id="content" tabIndex={-1}>
        {screens[screen]()}
      </main>
      <Footer />
    </>
  );
}

/** A button and not a link, because the address already says which screen is open. */
function skipToContent(): void {
  document.querySelector<HTMLElement>("#content")?.focus();
}

const TABS: readonly Tab[] = ["board", "day", "birth", "about"];

function Header({
  screen,
  place,
  today,
  onLanguage,
}: {
  readonly screen: Screen;
  readonly place: PlaceChoice;
  readonly today: string;
  onLanguage(): void;
}) {
  const { words, language, engine } = useUi();
  const current: Tab = screen === "compare" ? "board" : screen;
  const { value: day } = useAnswer(`${place.id} ${today}`, () => engine.day(place, today));
  return (
    <header className="top">
      {source.preview && <p className="preview">{words.preview}</p>}
      <div className="top-row">
        <a className="mark" href={ADDRESS.board}>
          <Mark />
          {words.appName}
        </a>
        <nav className="nav" aria-label={words.nav.label}>
          {TABS.map((tab) => (
            <a
              key={tab}
              href={ADDRESS[tab]}
              aria-current={tab === current ? "page" : undefined}
              onClick={() => scrollTo(0, 0)}
            >
              <NavIcon screen={tab} />
              <span>{words.nav[tab]}</span>
            </a>
          ))}
        </nav>
        {day && (
          <a className="today" href={ADDRESS.day}>
            <span className="unseen">{`${words.day.today}: `}</span>
            {`${day.tamilWeekday}, ${day.tamilDate}`}
          </a>
        )}
        <button
          type="button"
          className="language"
          lang={language === "ta" ? "en" : "ta"}
          onClick={onLanguage}
        >
          {words.otherLanguage}
        </button>
      </div>
    </header>
  );
}

function Footer() {
  const { words } = useUi();
  const [theme, setTheme] = useState(() => readTheme(store));
  return (
    <footer className="foot">
      <Choice<ThemeChoice>
        label={words.theme.label}
        value={theme}
        options={themesOf(words)}
        onChange={(next) => {
          setTheme(next);
          keepTheme(store, next);
          applyTheme(next);
        }}
      />
    </footer>
  );
}

function themesOf(words: Words): readonly { id: ThemeChoice; label: string }[] {
  return (["auto", "light", "dark"] as const).map((id) => ({ id, label: words.theme[id] }));
}

export function applyTheme(theme: ThemeChoice): void {
  const { dataset } = document.documentElement;
  if (theme === "auto") delete dataset.theme;
  else dataset.theme = theme;
}

/** The chart itself: twelve squares around an open courtyard, with one of them lit. */
function Mark() {
  return (
    <svg className="mark-sign" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M2 2h20v20H2zM7 2v5M12 2v5M17 2v5M7 17v5M12 17v5M17 17v5M2 7h20M2 12h5M2 17h20M17 12h5M7 7v10M17 7v10"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <rect className="mark-lit" x="12.75" y="2.75" width="3.5" height="3.5" />
    </svg>
  );
}

const ICONS: Readonly<Record<Tab, string>> = {
  board: "M3 3h18v18H3zM8 8h8v8H8zM8 3v5M16 3v5M8 16v5M16 16v5M3 8h5M3 16h5M16 8h5M16 16h5",
  day: "M4 5h16v15H4zM4 10h16M8 3v4M16 3v4M9 15h6",
  birth: "M12 3v3M12 18v3M3 12h3M18 12h3M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
  about: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 8v.01",
};

function NavIcon({ screen }: { readonly screen: Tab }) {
  return (
    <svg className="nav-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d={ICONS[screen]}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
