/** Every price on the site, in the Studio and in the admin's list comes from here, in baht. */
export const PRICE = { signature: 490, brand: 590, pack: 1470 };
/** The pack: this many events, each one like Brand, for the price of Signature. */
export const PACK = 3;
export const baht = (n: number) => `฿${n.toLocaleString("en-US")}`;
export const PACK_EACH = baht(Math.floor(PRICE.pack / PACK));
export const PACK_SAVES = baht(PRICE.brand * PACK - PRICE.pack);
/** How many days after the event each plan keeps the album. `company` is no longer sold; events opened with it keep what they had. */
export const PLAN_DAYS: Record<string, number> = { signature: 30, brand: 90, pack: 90, company: 90 };
/** The album days an owner may choose: up to the plan's, or what the event was already given. 0 is no end. */
export const daysFor = (plan: unknown, given: number) => {
  const most = given === 0 ? 3650 : Math.max(given, PLAN_DAYS[String(plan)] ?? 0);
  return [...new Set([7, 30, 90, 365, given || 0])].filter((d) => (d === 0 ? given === 0 : d <= most)).sort((a, b) => (a || 1e6) - (b || 1e6));
};
/** Signature leaves out using one's own LUT files. Free events have it, so people can try before they pay. */
export const hasLut = (plan: unknown) => plan !== "signature";
/** Finding photos by face follows the same plans. */
export const hasFaces = hasLut;
export const FACES_LOCKED = `ค้นหารูปด้วยใบหน้าอยู่ในแพ็กเกจ Brand ${baht(PRICE.brand)}`;
export const LUT_LOCKED = `ใส่ LUT ของคุณเองได้ในแพ็กเกจ Brand ${baht(PRICE.brand)}`;
