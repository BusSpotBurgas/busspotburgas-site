/** „Виж сайта като…“: бисквитка само на този браузър. Тя единствено ОТНЕМА права, никога не дава. */
export const VIEW_COOKIE = "view_as";
export type ViewAs = "guest" | "spotter";
export const asView = (v: unknown): ViewAs | null => (v === "guest" || v === "spotter" ? v : null);
