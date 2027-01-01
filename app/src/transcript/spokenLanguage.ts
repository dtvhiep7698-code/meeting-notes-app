type Heard = { text: string; vietnamese?: string };
type Language = "en" | "vi";

const wordsToDecide = 6;
const vietnameseShare = 0.6;

const wordsOf = (text: string) => text.split(/\s+/).filter(Boolean);

function languageOf(words: string[]): Language {
  const accented = words.filter((word) => /[^\x00-\x7f]/.test(word)).length;
  return accented >= words.length * vietnameseShare && words.length > 0 ? "vi" : "en";
}

function toSentence(text: string): string {
  const lower = text.trim().normalize("NFC").toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export function pickSpokenLanguage<S extends Heard, T extends { language: string; segments: S[] }>(transcript: T) {
  const { segments } = transcript;
  if (segments.every(({ vietnamese }) => vietnamese === undefined)) return transcript;
  const heard = segments.map(({ vietnamese = "" }) => wordsOf(vietnamese));
  const decided = heard.map((words) => (words.length >= wordsToDecide ? languageOf(words) : null));
  let current = decided.find((language) => language !== null) ?? languageOf(heard.flat());
  const picked = segments.map(({ vietnamese = "", ...segment }, index) => {
    current = decided[index] ?? current;
    return { language: current, segment: { ...segment, text: current === "vi" ? toSentence(vietnamese) : segment.text } };
  }).filter(({ segment }) => segment.text !== "");
  const vietnameseCount = picked.filter(({ language }) => language === "vi").length;
  return {
    ...transcript,
    language: vietnameseCount * 2 > picked.length ? "vi" : "en",
    segments: picked.map(({ segment }) => segment),
  };
}
