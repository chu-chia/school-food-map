import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitLab Pages 的網址可能在子路徑（例如 https://群組.gitlab.io/專案名/），
// CI 會提供 CI_PAGES_URL，從它取出路徑當作 base；本機開發時為 "/"
function pagesBase(): string {
  const url = process.env.CI_PAGES_URL;
  if (!url) return '/';
  return new URL(url).pathname.replace(/\/?$/, '/');
}

export default defineConfig({
  base: pagesBase(),
  plugins: [react()],
});
