import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "@playwright/test";


const host = "127.0.0.1";
const port = Number(process.env.VISUALIZER_PORT ?? 3021);
const origin = `http://${host}:${port}`;
const testId = `preview-${port}`;
const cacheDir = path.join(fileURLToPath(new URL(".", import.meta.url)), "node_modules", ".vite", testId);

process.env.VISUALIZER_CACHE_DIR = cacheDir;


export default defineConfig({
    testDir: "./tests",
    testMatch: "**/*.spec.js",
    fullyParallel: false,
    workers: 1,
    reporter: "list",
    use: {
        baseURL: origin,
        headless: true,
        launchOptions: {
            executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined
        }
    },
    webServer: {
        command: `node ../node_modules/vite/bin/vite.js preview --config vite.config.js --host ${host} --port ${port} --strictPort --bypass-lock`,
        cwd: ".",
        url: origin,
        reuseExistingServer: !process.env.CI
    }
});
