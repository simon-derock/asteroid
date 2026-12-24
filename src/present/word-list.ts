// Words that no text for users may hold (POS-007). A reader of each language should review this
// list, so it is written as plain words, without patterns to decode.
//
// English: a word stands for itself, and `fail*` for every word that begins with "fail".
// Tamil: endings change, so every entry is the beginning of a word: மரண stands for மரணம், மரணத்தை
// and so on, and நோய for நோய், நோயை and நோயால். `*` in front means that it counts inside a word too. After ≠ come words that only
// look alike, such as சந்தோஷம் (joy) for தோஷ. A space in an entry may be missing in the text.

export type WordGroup =
  /** Weakness, loss, trouble. */
  | "negative"
  /** Death, illness, danger, fate and curses. */
  | "frightening"
  /** Promises about the future, and telling people what they will become. */
  | "guarantee"
  /** Names of times to avoid (POS-008). */
  | "timeToAvoid";

export const ENGLISH_WORDS: Readonly<Record<WordGroup, string>> = {
  negative: `
    bad, badly, worse, worst, harm*, hurt*, suffer*, loss*, lose, loses, losing, lost, fail*,
    unluck*, unfortunate*, misfortune*, mishap*, miser*, sorrow*, grief, griev*, sad, sadness,
    trouble*, problem*, obstacle*, hurdle*, delay*, difficult*, struggl*, conflict*, enemy,
    enemies, debt*, poverty, poor, weak*, afflict*, debilitat*, combust*, malefic*, negative*,
    adverse*, hostile, unfavourabl*, unfavorabl*, unsuitable, wrong*, error*, sin, sins, sinful,
    cheat*, betray*, jealous*, remedy, remedies, remedial`,
  frightening: `
    death*, dead, deadly, die, dies, died, dying, kill*, murder*, suicid*, fatal*, danger*, curse*,
    doom*, evil*, demon*, ghost*, black magic, terribl*, terrif*, horribl*, scary, scared, fear*,
    afraid, fright*, warn*, disaster*, catastroph*, accident*, disease*, illness*, sick, sickness,
    cancer, divorc*, widow*, miscarr*, lifespan*, life span, longevity, dosh, dosha*, manglik*,
    sade sati, kala sarpa*, kaal sarp*`,
  guarantee: `
    guarant*, certainly, certainty, for certain, definite*, sure, surely, assur*, promis*, 100%,
    100 percent, no doubt, without doubt, undoubt*, destined, destiny, inevitabl*, bound to,
    foolproof, proven, you will, you'll, you’ll, you are going to, will succeed, will win,
    will become, will marry`,
  timeToAvoid: `
    avoid*, inauspicious*, rahu kalam, rahu kaalam, rahu kala, yamagand*, yama gand*, gulikai,
    gulika kal*, kuligai, chandrashtam*, varjya*, durmuhur*, thyajya*, tyajya*, kari naal, kari nal`,
};

export const TAMIL_WORDS: Readonly<Record<WordGroup, string>> = {
  negative: `
    *தோஷ ≠ சந்தோஷ, *தோசம ≠ சந்தோசம, *தோசத் ≠ சந்தோசத், கெட்ட, கெடுத, கெடுப, கேடு, தீய, தீமை, தீங்,
    துன்ப, துயர, துக்க, துரதி, சோகம, சோகத், கவலை, கஷ்ட, சிரம, நஷ்ட, இழப், இழந், தோல்வி, தடை,
    தடங்கல, தாமத, பிரச்ச, பிரச்ன, சிக்கல, சண்டை, பகை, எதிரி, விரோத, வறுமை, தரித்திர, கடன, ஏமாற்ற, மோச,
    பாவி, பாவ கிரக, பாவக் கிரக, பாப கிரக, பாபக் கிரக, அசுப, அமங்கல, அபசகுன, பலவீன, பலமிழ, வலுவிழ,
    நீச ≠ நீச்ச, அஸ்தங்க, எதிர்மறை, பரிகார, ஏற்றதல்ல, உகந்ததல்ல, கூடாது`,
  frightening: `
    *மரண, இறப், இறந், சாவு, சாவை, உயிரிழ, *கொலை, ஆபத், விபத், அபாய, சாப ≠ சாப், பயங்கர, பயம, பயத்,
    பயப், அச்சம, அச்சத், அச்சுறு, பீதி, பேய, பிசாசு, சூனிய, செய்வினை, நோய, பிணி, எச்சரி,
    அழிவ, அழிந், நாசம, நாசத், விதவை, விவாகரத், கருச்சிதை, ஆயுள், கண்டம, கண்டத், ஏழரை, அஷ்டமச் சனி,
    அஷ்டமத்து சனி, அஷ்டமத்துச் சனி, கண்டகச் சனி, கால சர்ப்ப`,
  guarantee: `
    நிச்சய, உறுதியாக, உறுதியான, உறுதியாய், உத்தரவாத, உத்திரவாத, கண்டிப்பா, சந்தேகமின்றி, சந்தேகமே இல்லை,
    சந்தேகமில்லை, தப்பாமல், தப்பாது, தவறாமல், வாக்குறுதி, 100%, 100 சதவீத, நூறு சதவீத, நூற்றுக்கு நூறு,
    வெற்றி பெறு, வெற்றி அடை, *வீர் ≠ வீர்ய, *ப்பீர்`,
  timeToAvoid: `
    தவிர், ராகு கால ≠ ராகு காலை, இராகு கால, எமகண்ட, யமகண்ட, எம கண்ட, குளிகை, சந்திராஷ்டம, கரிநாள், கரி நாள்,
    வார சூல, துர்முகூர்த்த, வர்ஜ்ய, தியாஜ்ய`,
};

/** A listed word that is right in one place. */
export interface AllowedText {
  readonly language: "ta" | "en";
  /** The words around the listed one, long enough to fit this place only. */
  readonly text: string;
  /** Counts only where it is the whole text. */
  readonly whole?: true;
  readonly reason: string;
}

export const ALLOWED_TEXTS: readonly AllowedText[] = [
  {
    language: "ta",
    text: "கண்டம்",
    whole: true,
    reason: "The name of the 10th yoga, as every almanac prints it (PAN-004).",
  },
  {
    language: "ta",
    text: "கண்டம் எனும் யோகம்",
    reason: "The same yoga inside a sentence.",
  },
];
