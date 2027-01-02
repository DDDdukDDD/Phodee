/** Every price on the site, in the Studio and in the admin's list comes from here, in baht. */
export const PRICE = { signature: 490, brand: 590, pack: 1470, company: 1500 };
/** The pack: this many events, each one like Brand, for the price of Signature. */
export const PACK = 3;
export const baht = (n: number) => `฿${n.toLocaleString("en-US")}`;
export const PACK_EACH = baht(Math.floor(PRICE.pack / PACK));
export const PACK_SAVES = baht(PRICE.brand * PACK - PRICE.pack);
/** Signature leaves out using one's own LUT files. Free events have it, so people can try before they pay. */
export const hasLut = (plan: unknown) => plan !== "signature";
/** Finding photos by face follows the same plans. */
export const hasFaces = hasLut;
export const FACES_LOCKED = `ค้นหารูปด้วยใบหน้าอยู่ในแพ็กเกจ Brand ${baht(PRICE.brand)}`;
export const LUT_LOCKED = `ใส่ LUT ของคุณเองได้ในแพ็กเกจ Brand ${baht(PRICE.brand)}`;
