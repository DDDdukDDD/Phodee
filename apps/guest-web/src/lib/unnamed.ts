/** The first event is made without asking anything. This is what the team sees until they name it; no card or guest page says it. */
export const UNNAMED = "งานแรกของฉัน";

/** What to print on a card: nothing while the event has no name of its own. */
export const cardTitle = (name: string, title?: string | null) => title || (name === UNNAMED ? "" : name);
/** What to call it in front of guests. */
export const guestTitle = (name: string, title?: string | null, otherwise = "รูปของคุณ") => cardTitle(name, title) || otherwise;
