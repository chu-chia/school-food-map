// 驗證 public/data 的資料格式（開發文件 §9.5），CI 中執行；任何錯誤都讓程序以非 0 結束
// 規則在 scripts/lib/validate.ts，建置時（vite.config.ts）也會跑同一份
import { resolve } from 'node:path';

import { validateData } from './lib/validate';

const { errors, warnings, summary } = validateData(resolve(import.meta.dirname, '..', 'public', 'data'));
for (const line of summary) console.log(`✓ ${line}`);
for (const line of warnings) console.warn(line.startsWith(' ') ? line : `⚠ ${line}`);
for (const { file, messages } of errors) {
  console.error(`✗ ${file}`);
  for (const m of messages) console.error(`  - ${m}`);
}
process.exit(errors.length ? 1 : 0);
