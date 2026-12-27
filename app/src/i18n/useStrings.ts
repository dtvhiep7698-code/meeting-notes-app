import { useLocales } from "expo-localization";
import { type Strings, dictionaries, pickLanguage } from "./strings.ts";

export function useStrings(): Strings {
  return dictionaries[pickLanguage(useLocales()[0]?.languageCode)];
}
