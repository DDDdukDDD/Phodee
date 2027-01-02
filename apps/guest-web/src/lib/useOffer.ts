import { useEffect, useState } from "react";
import { cleanOffer, OFFER, type Offer } from "./offer";

let known: Offer | null = null;
/** What is free today. Starts from the usual values, so nothing waits for the answer. */
export const useOffer = (): Offer => useOfferState()[0];
/** With whether the answer is in, for a page that stands or falls with it. */
export function useOfferState(): [Offer, boolean] {
  const [asked, setAsked] = useState(known !== null);
  const [offer, setOffer] = useState(known || OFFER);
  useEffect(() => {
    let gone = false;
    fetch("/api/public/offer")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        known = cleanOffer(d);
        if (!gone) setOffer(known);
      })
      .catch(() => {})
      .finally(() => !gone && setAsked(true));
    return () => {
      gone = true;
    };
  }, []);
  return [offer, asked];
}
