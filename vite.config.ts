import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

import { validateData } from './scripts/lib/validate';

// GitLab Pages 的網址可能在子路徑（例如 https://群組.gitlab.io/專案名/），
// CI 會提供 CI_PAGES_URL，從它取出路徑當作 base；本機開發時為 "/"
function pagesBase(): string {
  const url = process.env.CI_PAGES_URL;
  if (!url) return '/';
  return new URL(url).pathname.replace(/\/?$/, '/');
}

/** 建置前驗證 public/data（規則與 npm run validate:data 相同）；瀏覽器端因此不必載入 zod */
function validateDataPlugin(): Plugin {
  const dataDir = resolve(import.meta.dirname, 'public/data');
  const check = () => {
    const { errors, warnings } = validateData(dataDir);
    for (const w of warnings) console.warn(w);
    return errors.map(({ file, messages }) => `✗ ${file}\n${messages.map((m) => `  - ${m}`).join('\n')}`).join('\n');
  };
  return {
    name: 'validate-data',
    buildStart() {
      const message = check();
      if (message && this.environment?.mode !== 'dev') this.error(`資料驗證失敗：\n${message}`);
      if (message) console.error(`資料驗證失敗：\n${message}`);
    },
    // 開發中改了資料檔就重新驗證，只顯示錯誤不中斷
    handleHotUpdate({ file }) {
      if (file.startsWith(dataDir) || file.endsWith('src/content/picks.ts')) {
        const message = check();
        if (message) console.error(`資料驗證失敗：\n${message}`);
      }
    },
  };
}

/**
 * 首次載入：清單需要的程式與資料優先；地圖程式（約 270 KB）用低優先度的 prefetch 提早下載，
 * 網路一有空檔就開始抓，地圖元件要用時已經在快取裡。建置輸出的 JSON 去掉縮排
 */
function firstLoadPlugin(): Plugin {
  let outDir = 'dist';
  let base = '/';
  return {
    name: 'first-load',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
      base = config.base;
    },
    transformIndexHtml(html, ctx) {
      const files = Object.values(ctx.bundle ?? {})
        .filter((c) => c.type === 'chunk' && (c.name === 'maplibre-gl' || c.name === 'MapView'))
        .map((c) => c.fileName);
      return {
        html,
        tags: files.map((file) => ({ tag: 'link', attrs: { rel: 'modulepreload', href: `${base}${file}`, fetchpriority: 'low', crossorigin: true }, injectTo: 'head' as const })),
      };
    },
    closeBundle() {
      const dir = resolve(outDir, 'data');
      for (const file of readdirSync(dir).filter((f) => /\.(json|geojson)$/.test(f))) {
        const path = resolve(dir, file);
        writeFileSync(path, JSON.stringify(JSON.parse(readFileSync(path, 'utf8'))));
      }
    },
  };
}

export default defineConfig({
  base: pagesBase(),
  plugins: [react(), validateDataPlugin(), firstLoadPlugin()],
});
