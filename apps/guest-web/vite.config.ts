import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import react from "@vitejs/plugin-react";
import { build, defineConfig, type Plugin } from "vite";

const root = path.dirname(fileURLToPath(import.meta.url));

/** After the build: index.html becomes the home page with its words in it, manual.html the guide, 404.html the answer to a
    wrong address, and app.html stays the empty page that every other address opens (public/_redirects). */
function publicPages(): Plugin {
  return {
    name: "phodee-public-pages",
    apply: "build",
    async writeBundle(options, bundle) {
      const out = options.dir!;
      // Inside node_modules, so the built file finds React.
      const temp = path.join(root, "node_modules", `.prerender-${process.pid}`);
      await build({
        root,
        configFile: false,
        logLevel: "warn",
        plugins: [react()],
        build: { ssr: "src/prerender.tsx", outDir: temp, emptyOutDir: true, copyPublicDir: false, rollupOptions: { output: { entryFileNames: "prerender.mjs" } } },
      });
      try {
        const { pages, missing, llms } = await import(pathToFileURL(path.join(temp, "prerender.mjs")).href);
        const shell = fs.readFileSync(path.join(out, "index.html"), "utf8");
        const put = (file: string, text: string) => fs.writeFileSync(path.join(out, file), text);
        const swap = (html: string, find: RegExp | string, to: string) => {
          const next = html.replace(find, () => to);
          if (next === html) throw new Error(`index.html has no ${find}`);
          return next;
        };
        put("app.html", shell);
        for (const p of pages()) {
          // Its style sheet is asked for at once: the words are there before the program is.
          const styles = Object.values(bundle).flatMap((c) =>
            c.type === "chunk" && c.facadeModuleId?.replace(/\\/g, "/").endsWith(`/src/${p.source}`) ? [...(c.viteMetadata?.importedCss || [])] : []
          );
          let html = swap(shell, /<title>.*?<\/title>/, `<title>${p.title}</title>`);
          html = swap(html, /(<meta name="description" content=)"[^"]*"/, `<meta name="description" content="${p.description}"`);
          html = swap(html, '<html lang="th">', '<html lang="th" data-color="phodee">');
          html = swap(html, "</head>", `${styles.map((s) => `    <link rel="stylesheet" crossorigin href="/${s}">\n`).join("")}${p.head}</head>`);
          put(p.file, swap(html, '<div id="root"></div>', `<div id="root">${p.body}</div>`));
        }
        let lost = swap(shell, /<title>.*?<\/title>/, "<title>ไม่พบหน้านี้ · Phodee</title>");
        lost = swap(lost, /\s*<script type="module"[^>]*><\/script>/, "");
        lost = swap(lost, '<html lang="th">', '<html lang="th" data-color="phodee">');
        put("404.html", swap(lost, '<div id="root"></div>', missing));
        put("llms.txt", llms);
      } finally {
        fs.rmSync(temp, { recursive: true, force: true });
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), publicPages()],
  worker: { format: "es" },
  optimizeDeps: { exclude: ["onnxruntime-web"] },
  // "npm run dev:cloud" runs the API beside this server.
  server: { proxy: { "/api": { target: "http://127.0.0.1:8788", changeOrigin: false } } },
});
