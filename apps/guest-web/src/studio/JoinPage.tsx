import { useEffect } from "react";
import { Join } from "./SignIn";

export function JoinPage({ invite }: { invite: string }) {
  useEffect(() => {
    document.title = "เข้าช่วยงาน | Phodee";
  }, []);
  return <Join invite={invite} onDone={() => window.location.replace("/studio")} />;
}
