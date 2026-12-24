// The panchangam. Other folders import it from here.
//
// Every function takes a Sky and, where the horizon matters, a Place. It throws a RangeError when
// the answer lies outside the sky's range. Near the poles, where the Sun may not rise, the answer
// is a `NoSunrise` value instead.

export { chennaiDateIfDifferent } from "./chennai-date.ts";
export { type DayLimb, type DayLimbs, limbsOfDay } from "./day-limbs.ts";
export { type DayLord, dayLordAt } from "./day-lord.ts";
export { type CalendarWeekday, type DaysShown, daysAt } from "./days-shown.ts";
export {
  type Karana,
  type KaranaName,
  karanaNameOf,
  LIMB_KINDS,
  type Limb,
  type LimbKind,
  limbAt,
  limbNumberAt,
  limbsDuring,
  type PadaSpan,
  padaAt,
  type Tithi,
  type Yoga,
} from "./limbs.ts";
export { tamilMonthStart } from "./month-start.ts";
export { type Panchangam, panchangamAt } from "./panchangam.ts";
export { type NoSunrise, type SolarDay, solarDayAt, sunrisesDuring } from "./sunrise.ts";
export {
  type CloseStart,
  type DatedTamilDay,
  datedTamilDayAt,
  type TamilDate,
  type TamilMonth,
  tamilDateOf,
} from "./tamil-date.ts";
export { type LocalClock, type TamilDay, tamilDayAt, type Vaaram } from "./tamil-day.ts";
