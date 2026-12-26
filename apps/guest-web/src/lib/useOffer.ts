import { useEffect, useState } from "react";
import { cleanOffer, OFFER, type Offer } from "./offer";

let known: Offer | null = null;
/** What is free today. Starts from the usual values, so nothing waits for the answer. */
export function useOffer(): Offer {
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
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, []);
  return offer;
}
