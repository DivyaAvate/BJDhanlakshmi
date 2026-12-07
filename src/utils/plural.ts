/** "1 Gift" / "3 Gifts": the singular form only when the count is exactly 1. */
export const pluralWord = (n: unknown, one: string, many: string): string => (Number(n) === 1 ? one : many);
export const countNoun = (n: unknown, one: string, many: string): string => `${n ?? 0} ${pluralWord(n, one, many)}`;
