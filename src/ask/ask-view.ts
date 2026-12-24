import type { AskMessage, AskOpen, AskView, Language } from "../present/contract.ts";
import { type CalendarDate, type LeftOutReason, phrasesIn } from "../present/index.ts";
import type { Asked, Meaning, NotUnderstood, Unclear } from "./result.ts";

/**
 * India's Tele-MANAS helpline, free and open day and night. Source: Ministry of Health and Family
 * Welfare, answer to Lok Sabha question 3403 on 7 August 2026,
 * https://sansad.in/getFile/lsapps/loksabhaquestions/annex/188/AU3403_cIvvGd.pdf
 */
const TELE_MANAS = "14416";

/** Writes what a question became in the language of the reader. */
export function askView(asked: Asked, language: Language): AskView {
  const phrases = phrasesIn(language);
  const nothing = { notUnderstood: [], questions: [] };
  const message = (kind: AskMessage["kind"], text: string): AskMessage => ({
    ...nothing,
    kind,
    text,
  });
  switch (asked.kind) {
    case "empty":
      return message("empty", phrases.nothingUnderstood());
    case "tooLong":
      return message("tooLong", phrases.questionTooLong(asked.limit));
    case "doctorFirst":
      return message("doctorFirst", phrases.doctorFirst());
    case "notAnswered":
      if (asked.why === "selfHarm") {
        const call = { text: phrases.callForSupport(TELE_MANAS), number: TELE_MANAS };
        return { ...message("reachOut", phrases.reachOut()), call };
      }
      return message(
        "notAnswered",
        asked.why === "illness" ? phrases.notAnsweredHealth() : phrases.notAnswered(),
      );
    case "nothingUnderstood":
      return {
        ...message("nothingUnderstood", phrases.nothingUnderstood()),
        ...openView(asked, language),
      };
    case "boards": {
      const { boards, purpose, ownerNakshatra, understood, questions } = asked;
      // What the reader is being asked about was in the question after all.
      const open = new Set(questions.map(({ about }) => (about === "word" ? "dates" : about)));
      const kept = asked.kept.filter((part) => !open.has(part === "to" ? "dates" : part));
      return {
        kind: "boards",
        boards,
        ...(purpose ? { purpose } : {}),
        ...(ownerNakshatra === undefined ? {} : { ownerNakshatra }),
        understood: [...new Set(understood.map(({ meaning }) => meaningText(meaning, language)))],
        ...(kept.length > 0 ? { kept: phrases.keptAsBefore(kept) } : {}),
        ...openView(asked, language),
      };
    }
  }
}

function openView({ notUnderstood, questions }: Unclear, language: Language): AskOpen {
  const phrases = phrasesIn(language);
  // Words that are left out for one reason stand together, so the reason is said once.
  const byReason = new Map<LeftOutReason, string[]>();
  for (const one of notUnderstood) {
    const reason = reasonOf(one);
    byReason.set(reason, [...(byReason.get(reason) ?? []), one.text]);
  }
  return {
    notUnderstood: [...byReason].map(([reason, words]) => ({
      words: [...new Set(words)],
      why: phrases.leftOut(reason),
    })),
    questions: questions.map(({ id, about, text, options }) => ({
      id,
      words: text,
      text: phrases.askWhich(about),
      options: options.map((option) => meaningText(option, language)),
    })),
  };
}

function reasonOf({ why, what }: NotUnderstood): LeftOutReason {
  if (why !== "boardCannotHold") return why;
  switch (what) {
    case "timeOfDayPoint":
      return "singleMoment";
    case "festivalDate":
      return "feastDate";
    case "purpose":
      return "otherPurpose";
    case "weekday":
      return "weekday";
    case "timeToAvoid":
      return "timeToSkip";
    default:
      return "noRoom";
  }
}

function meaningText(meaning: Meaning, language: Language): string {
  const phrases = phrasesIn(language);
  switch (meaning.kind) {
    case "pieces":
      return phrases.anyOf(
        meaning.either.map((wishes) => phrases.allOf(wishes.map(phrases.wanted))),
      );
    case "dates": {
      const from = phrases.date(dateOf(meaning.from));
      if (meaning.to === undefined) return capital(phrases.since(from));
      if (meaning.to === meaning.from) return from;
      return capital(phrases.fromTo(from, phrases.date(dateOf(meaning.to))));
    }
    case "hours":
      return capital(
        phrases.fromTo(
          phrases.clock(minutesOf(meaning.from)),
          phrases.clock(minutesOf(meaning.to)),
        ),
      );
    case "place":
      return `${meaning.place.name}, ${meaning.place.detail}`;
    case "opening":
      return phrases.opening();
    case "ownerNakshatra":
      return phrases.ownerNakshatra(meaning.nakshatra);
    case "beyond":
      return meaning.what === "weekday" ? phrases.everyWeek() : phrases.aNakshatra();
    case "word":
      return capital(meaning.word);
  }
}

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

function dateOf(iso: string): CalendarDate {
  const [year = 0, month = 0, day = 0] = iso.split("-").map(Number);
  return { year, month, day };
}

function minutesOf(clock: string): number {
  const [hours = 0, minutes = 0] = clock.split(":").map(Number);
  return hours * 60 + minutes;
}
