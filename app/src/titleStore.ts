import { Directory, File, Paths } from "expo-file-system";
import { recoverPartials, writeSafely } from "./safeFile.ts";
import { type Titles, parseTitles } from "./titles.ts";

const fileName = "titles.json";

export function loadTitles(): Titles {
  const directory = new Directory(Paths.document);
  recoverPartials(directory);
  const file = new File(directory, fileName);
  if (!file.exists) return {};
  try {
    return parseTitles(JSON.parse(file.textSync()));
  } catch {
    return {};
  }
}

export function saveTitles(titles: Titles): void {
  writeSafely(new Directory(Paths.document), fileName, JSON.stringify(titles));
}
