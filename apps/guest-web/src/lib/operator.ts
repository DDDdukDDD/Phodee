/** Who runs Phodee, as shown on the privacy and terms pages. While either is empty the live site has neither page nor any link to them. */
export const OPERATOR: string = "";
export const CONTACT_EMAIL: string = "";
/** When these are filled in, also add /privacy and /terms to public/_redirects and public/sitemap.xml.
    Drafts show only on this computer (npm run dev), never in a published build. */
export const LEGAL_READY = import.meta.env.DEV || Boolean(OPERATOR && CONTACT_EMAIL);
/** The day the current wording of both pages took effect. */
export const LEGAL_DATE = "26 ธันวาคม 2026";
