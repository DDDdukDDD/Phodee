import { useEffect } from "react";
import { Back } from "./Back";
import { Setup } from "./studio/Setup";

/** The setup guide without signing in, to send to someone who has never used the system. */
export function StartPage({ files = "/manual", laptop }: { files?: string; laptop?: boolean }) {
  useEffect(() => {
    document.title = "เริ่มใช้ครั้งแรก · Phodee";
  }, []);
  return (
    <main className="page manual start">
      <Back also="/manual" />
      <header>
        <h1>เริ่มใช้ครั้งแรก</h1>
        <p className="mute">เลือกแบบงาน แล้วทำตามทีละขั้น</p>
      </header>
      <Setup files={files} laptop={laptop} />
      <p className="no-print">
        <a href="/manual">คู่มือฉบับเต็ม</a>
      </p>
    </main>
  );
}
