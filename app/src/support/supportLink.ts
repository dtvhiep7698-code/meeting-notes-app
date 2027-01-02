export const supportLink: string = "";

export function isKofiPage(link: string) {
  return /^https:\/\/ko-fi\.com\/[A-Za-z0-9_]+$/.test(link);
}
