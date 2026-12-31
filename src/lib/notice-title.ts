/** Има ли в заглавието поне 2 букви или цифри (емоджитата не се броят)? */
export const hasWords = (s: string) => (s.match(/[\p{L}\p{N}]/gu)?.length ?? 0) >= 2;
