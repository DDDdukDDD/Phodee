import { FEATURES, FACE_FIND } from "./lib/features";
import "./features.css";

/** The full list under the prices: every plan has all of it. */
export const AllFeatures = () => (
  <div className="allf">
    <h3>ทุกแพ็กเกจได้เครื่องมือเหล่านี้ครบ</h3>
    <div>
      {FEATURES.map((g) => (
        <section key={g.name}>
          <h4>{g.name}</h4>
          <ul>{g.rows.map((r) => <li key={r}>{r}</li>)}</ul>
        </section>
      ))}
    </div>
    <p>
      <b>Brand ได้เพิ่ม</b> <span>{FACE_FIND}</span> <span>ใส่ LUT ของคุณเอง</span> <span>หน้าแขกไม่มีชื่อ Phodee</span> <span>ปุ่มจองคิวบนหน้ารับรูป</span> <span>เก็บอัลบั้ม 90 วัน</span>
    </p>
  </div>
);
