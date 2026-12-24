import type { Language, PlaceChoice } from "../../present/contract.ts";

// A few towns for the fake engine. Positions are rounded, and the identifiers are made up.

type Both = readonly [ta: string, en: string];
const TAMIL_NADU: Both = ["தமிழ்நாடு, இந்தியா", "Tamil Nadu, India"];

const TOWNS: readonly (readonly [
  name: Both,
  detail: Both,
  latitude: number,
  longitude: number,
  zone: string,
])[] = [
  [["சென்னை", "Chennai"], TAMIL_NADU, 13.08, 80.27, "Asia/Kolkata"],
  [["மதுரை", "Madurai"], TAMIL_NADU, 9.92, 78.12, "Asia/Kolkata"],
  [["கோயம்புத்தூர்", "Coimbatore"], TAMIL_NADU, 11.02, 76.96, "Asia/Kolkata"],
  [["திருச்சிராப்பள்ளி", "Tiruchirappalli"], TAMIL_NADU, 10.79, 78.7, "Asia/Kolkata"],
  [["தஞ்சாவூர்", "Thanjavur"], TAMIL_NADU, 10.79, 79.14, "Asia/Kolkata"],
  [["காரைக்குடி", "Karaikudi"], TAMIL_NADU, 10.07, 78.78, "Asia/Kolkata"],
  [
    ["யாழ்ப்பாணம்", "Jaffna"],
    ["வட மாகாணம், இலங்கை", "Northern Province, Sri Lanka"],
    9.66,
    80.01,
    "Asia/Colombo",
  ],
  [
    ["கொழும்பு", "Colombo"],
    ["மேல் மாகாணம், இலங்கை", "Western Province, Sri Lanka"],
    6.93,
    79.85,
    "Asia/Colombo",
  ],
  [["சிங்கப்பூர்", "Singapore"], ["சிங்கப்பூர்", "Singapore"], 1.29, 103.85, "Asia/Singapore"],
  [["கோலாலம்பூர்", "Kuala Lumpur"], ["மலேசியா", "Malaysia"], 3.14, 101.69, "Asia/Kuala_Lumpur"],
  [
    ["லண்டன்", "London"],
    ["இங்கிலாந்து, ஐக்கிய இராச்சியம்", "England, United Kingdom"],
    51.51,
    -0.13,
    "Europe/London",
  ],
  [["லண்டன்", "London"], ["ஒன்டாரியோ, கனடா", "Ontario, Canada"], 42.98, -81.23, "America/Toronto"],
];

export function fakePlaces(text: string, language: Language): readonly PlaceChoice[] {
  const wanted = text.trim().toLocaleLowerCase();
  if (!wanted) return [];
  return TOWNS.flatMap(([name, detail, latitude, longitude, zone], index) =>
    name.some((written) => written.toLocaleLowerCase().startsWith(wanted))
      ? [
          {
            id: `invented-${index}`,
            name: pick(name, language),
            detail: pick(detail, language),
            latitude,
            longitude,
            zone,
          },
        ]
      : [],
  );
}

export function pick(both: Both, language: Language): string {
  return both[language === "ta" ? 0 : 1];
}

/** Whether this is a complete name of the town, in either language. */
export function isWholeName(name: string, id: string): boolean {
  const [names] = TOWNS[Number(id.replace("invented-", ""))] ?? [];
  const wanted = name.trim().toLocaleLowerCase();
  return names?.some((written) => written.toLocaleLowerCase() === wanted) ?? false;
}
