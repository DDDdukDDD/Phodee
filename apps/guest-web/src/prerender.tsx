// Runs while building, not in the browser: the words of the public pages, so search engines and AI answers can read them without running the site.
import { renderToStaticMarkup } from "react-dom/server";
import { baht, PACK, PRICE } from "./lib/prices";
import { FEATURES, FACE_FIND } from "./lib/features";
import { faqOf, Landing, plansOf } from "./Landing";
import { Guide } from "./Guide";
import { OFFER } from "./lib/offer";
import { HOME, MANUAL, SITE } from "./lib/pages";

const PLANS = plansOf(OFFER);
const FAQ = faqOf(OFFER);

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const price = (p: string) => (p === "ฟรี" ? "0" : p.replace(/[^\d]/g, ""));

/** Only what the page itself says: search engines punish facts a visitor cannot see. */
const ABOUT = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", "@id": `${SITE}/#org`, name: "Phodee", url: `${SITE}/`, logo: `${SITE}/icon-180.png` },
    { "@type": "WebSite", "@id": `${SITE}/#site`, name: "Phodee", url: `${SITE}/`, inLanguage: "th", publisher: { "@id": `${SITE}/#org` } },
    {
      "@type": "SoftwareApplication",
      name: "Phodee",
      alternateName: "Phodee Studio",
      url: `${SITE}/`,
      description: HOME.description,
      image: `${SITE}/landing/share.jpg`,
      applicationCategory: "MultimediaApplication",
      operatingSystem: "Web",
      inLanguage: "th",
      publisher: { "@id": `${SITE}/#org` },
      offers: PLANS.map((p) => ({ "@type": "Offer", name: p.name, price: price(p.price), priceCurrency: "THB", description: [p.per, ...p.points].join(" · ") })),
    },
    { "@type": "FAQPage", mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
  ],
};

const head = (p: typeof HOME, more = "") => `
    <link rel="canonical" href="${SITE}${p.path}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Phodee" />
    <meta property="og:locale" content="th_TH" />
    <meta property="og:url" content="${SITE}${p.path}" />
    <meta property="og:title" content="${esc(p.title)}" />
    <meta property="og:description" content="${esc(p.description)}" />
    <meta property="og:image" content="${SITE}/landing/share.jpg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />${more}
  `;

export const pages = () => [
  {
    file: "index.html",
    source: "Landing.tsx",
    ...HOME,
    title: esc(HOME.title),
    description: esc(HOME.description),
    // "<" is written another way so no text can close the tag early.
    head: head(HOME, `\n    <script type="application/ld+json">${JSON.stringify(ABOUT).replace(/</g, "\\u003c")}</script>`),
    body: renderToStaticMarkup(<Landing />),
  },
  {
    file: "manual.html",
    source: "Guide.tsx",
    ...MANUAL,
    title: esc(MANUAL.title),
    description: esc(MANUAL.description),
    head: head(MANUAL),
    body: renderToStaticMarkup(<Guide />),
  },
];

/** For someone who mistyped an address, and for search engines, which must not keep pages that do not exist. */
export const missing = renderToStaticMarkup(
  <main className="page manual start">
    <a className="brand-mark" href="/">
      Phodee<i>.</i>
    </a>
    <header>
      <h1>ไม่พบหน้านี้</h1>
      <p className="mute">ลิงก์อาจพิมพ์ไม่ครบ หรือหน้านี้ถูกย้ายไปแล้ว</p>
    </header>
    <div className="links">
      <a className="txt" href="/">
        ไปหน้าแรก
      </a>
      <a className="txt" href="/get">
        รับรูปจากรหัสใต้การ์ด
      </a>
    </div>
  </main>
);

/** A plain summary for AI assistants, from the same words as the page. */
export const llms = `# Phodee

> ${HOME.description}

Phodee (www.phodee.com) คือระบบสำหรับช่างภาพงานแต่ง รับปริญญา และอีเวนต์ ส่งรูปในงานให้แขกด้วย QR พร้อมคัดรูป แต่งรูป และทำการ์ดโฟโต้บูธ เป็นภาษาไทย ใช้ผ่านเว็บ ไม่ต้องติดตั้งแอป

## วิธีทำงาน

ทุกอย่างทำใน Phodee Studio ซึ่งเปิดบนเว็บได้ทั้งคอม มือถือ และ iPad เข้าด้วยอีเมล ไม่ต้องตั้งรหัสผ่าน

1. ถ่ายด้วยมือถือ iPad หรือกล้องที่ต่อกับคอม หรือเลือกรูปที่มีอยู่
2. ส่งรูปขึ้นอัลบั้มของแขกทันที คัดก่อนปล่อย หรือเลือกรูปมาทำการ์ด และให้ระบบทำการ์ดให้อัตโนมัติได้
3. บันทึก ส่งเป็นรูปเข้า LINE หรือให้แขกสแกน QR รับรูปโดยไม่ต้องลงแอป

## ฟีเจอร์ที่มีครบทุกแพ็กเกจ

${FEATURES.map((g) => `- ${g.name}: ${g.rows.join(", ")}`).join("\n")}
- เฉพาะงานฟรี Brand เหมา และงานบริษัท: ${FACE_FIND} (ช่างภาพเปิดเองเป็นงานๆ) และใส่ไฟล์ LUT (.cube) ของคุณเอง

## ราคา (บาท)

${PLANS.map((p) => `- ${p.name}: ${p.price} ${p.per} (${p.points.join(", ")})`).join("\n")}
- เหมา ${PACK} งาน: ${baht(PRICE.pack)} ใช้ได้ภายใน 12 เดือน ทุกงานได้เหมือน Brand
- งานบริษัท: เริ่ม ฿1,500 ต่องาน ซ่อนชื่อ Phodee อัลบั้มเก็บ 90 วัน

## คำถามที่พบบ่อย

${FAQ.map(([q, a]) => `### ${q}\n\n${a}`).join("\n\n")}

## หน้าเว็บ

- [หน้าแรกและลองทำการ์ด](${SITE}/)
- [คู่มือ](${SITE}/manual)
`;
