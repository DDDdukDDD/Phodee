// The home page only ("/"): what LINE and Facebook show when its link is shared.
// Every page shares one index.html, and a guest's photo link must not carry Phodee's own advert, so it is not in there.
const TAGS = `
    <link rel="canonical" href="https://www.phodee.com/" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Phodee" />
    <meta property="og:url" content="https://www.phodee.com/" />
    <meta property="og:title" content="เก็บทุกโมเมนต์ดีๆ เป็นภาพแห่งความทรงจำ" />
    <meta property="og:description" content="ถ่ายรูป ทำเป็นการ์ดสวยๆ เก็บไว้เอง ส่งให้เพื่อน หรือให้แขกสแกน QR ลองทำการ์ดได้ฟรี" />
    <meta property="og:image" content="https://www.phodee.com/landing/share.jpg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
  `;

export async function onRequest(context: { next: () => Promise<Response> }): Promise<Response> {
  const page = await context.next();
  if (page.status !== 200 || !page.headers.get("content-type")?.includes("text/html")) return page;
  const html = (await page.text())
    .replace(/<title>.*?<\/title>/, "<title>Phodee · เก็บทุกโมเมนต์ดีๆ เป็นภาพแห่งความทรงจำ</title>")
    .replace("</head>", `${TAGS}</head>`);
  const headers = new Headers(page.headers);
  headers.delete("content-length");
  return new Response(html, { status: 200, headers });
}
