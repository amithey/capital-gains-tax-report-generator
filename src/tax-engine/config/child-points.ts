/**
 * נקודות לכל ילד לפי הגיל שמלא לו בשנת המס. הסדר בכל זוג הוא עמודת האם
 * (או ההורה הזכאי לעמודה זו) ואחריה עמודת ההורה השני. ללא דחיית נקודה.
 * לוח 25: https://library.mevaker.gov.il/sites/DigitalLibrary/Documents/2021/72A-2/2021-72A-Part2-306-Hatavot-Mas.pdf#page=83
 * 2022-23: https://www.gov.il/BlobFolder/dynamiccollectorresultitem/employers-info-190423-1/he/IncomeTax_employers-info-190423-1.pdf
 * 2024-25: https://www.gov.il/BlobFolder/generalpage/income-tax-guide-knowyourright/he/Guides_IncomeTax_da-2025.pdf#page=67
 */
export const CHILD_BANDS = [
  { key: "birth", label: "שנת הלידה", original: [1.5, 1.5], temporary: [1.5, 1.5], current: [2.5, 2.5] },
  { key: "oneTwo", label: "גיל 1–2", original: [2.5, 2.5], temporary: [2.5, 2.5], current: [4.5, 4.5] },
  { key: "three", label: "גיל 3", original: [2.5, 2.5], temporary: [2.5, 2.5], current: [3.5, 3.5] },
  { key: "fourFive", label: "גיל 4–5", original: [2.5, 2.5], temporary: [2.5, 2.5], current: [2.5, 2.5] },
  { key: "sixTwelve", label: "גיל 6–12", original: [1, 0], temporary: [2, 1], current: [2, 1] },
  { key: "teens", label: "גיל 13–17", original: [1, 0], temporary: [1, 0], current: [2, 1] },
  { key: "eighteen", label: "גיל 18", original: [0.5, 0], temporary: [0.5, 0], current: [0.5, 0] },
] as const;

export type ChildBand = typeof CHILD_BANDS[number]["key"];
export function childPeriod(year: number) {
  return year >= 2024 ? "current" : year >= 2022 ? "temporary" : "original";
}
