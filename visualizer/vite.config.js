import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";


const projectRoot = fileURLToPath(new URL("../", import.meta.url));

const browserPathShim = {
    name: "browser-path-shim",
    enforce: "pre",
    resolveId(source) {
        if (source === "node:path") {
            return "\0browser-path";
        }
    },
    load(id) {
        if (id === "\0browser-path") {
            return `import path from "path-browserify";\nexport default { default: path, ...path };\n${["join", "resolve", "normalize", "dirname", "basename", "extname", "relative", "isAbsolute", "parse", "format", "sep", "delimiter", "posix", "win32"].map((name) => `export const ${name} = path.${name};`).join("\n")}`;
        }
    }
};

const performanceShim = {
    name: "browser-performance-shim",
    enforce: "pre",
    load(id) {
        if (id.replaceAll("\\", "/").endsWith("/shared/stats.js")) {
            return "exports.startTime = () => performance.now(); exports.endTime = (start) => performance.now() - start;";
        }
    }
};


export default defineConfig({
    root: fileURLToPath(new URL(".", import.meta.url)),
    base: "./",
    resolve: {
        alias: {
            "node:path": "path-browserify"
        }
    },
    plugins: [browserPathShim, performanceShim],
    cacheDir: process.env.VISUALIZER_CACHE_DIR ?? "node_modules/.vite",
    optimizeDeps: {
        include: ["eslint/universal"]
    },
    server: {
        port: 3020,
        strictPort: true,
        fs: {
            allow: [projectRoot]
        }
    },
    preview: {
        fs: {
            allow: [projectRoot]
        }
    },
    define: {
        "process.env": {},
        "process.browser": true,
        "process.cwd": "() => '/'"
    },
    build: {
        target: "es2022",
        outDir: "dist",
        emptyOutDir: true
    }
});
