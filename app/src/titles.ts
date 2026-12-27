import { formatRecordingTitle } from "./format.ts";

export type Titles = Readonly<Record<string, string>>;

export const maxTitleLength = 60;

export function cleanTitle(input: string): string {
  return input.replace(/\s+/g, " ").trim().slice(0, maxTitleLength).trim();
}

export function parseTitles(value: unknown): Titles {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1] !== ""));
}

export function withoutTitles(titles: Titles, names: readonly string[]): Titles {
  return Object.fromEntries(Object.entries(titles).filter(([name]) => !names.includes(name)));
}

export function renameRecordings(titles: Titles, names: readonly string[], input: string): Titles {
  const title = cleanTitle(input);
  const others = withoutTitles(titles, names);
  if (title === "") return others;
  if (names.length === 1) return { ...others, [names[0]]: title };
  const oldestFirst = [...names].sort();
  return { ...others, ...Object.fromEntries(oldestFirst.map((name, index) => [name, `${title}_${index + 1}`])) };
}

export function titleOf(titles: Titles, name: string): string {
  return titles[name] ?? formatRecordingTitle(name);
}

export function documentTitle(titles: Titles, name: string): string {
  const title = titles[name];
  return title ? `${title} (${formatRecordingTitle(name)})` : formatRecordingTitle(name);
}

export function shareName(titles: Titles, name: string): string {
  const original = name.replace(/\.[^.]+$/, "");
  const safe = (titles[name] ?? "").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").replace(/^[. ]+|[. ]+$/g, "");
  return safe || original;
}
