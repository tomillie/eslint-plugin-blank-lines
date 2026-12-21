import { installBrowserShims } from "./browser-shims.js";


/**
 * Installs browser shims and lazily loads the ESLint-based preview engine.
 * @returns {Promise<object>} Engine exposing an `analyze` method.
 */
export async function createPreviewEngine() {
    installBrowserShims();
    const { lintSample } = await import("./lint.js");

    return {
        engine: "ESLint Linter.verifyAndFix",
        /**
         * Runs the real spacing rule against source using the current visualizer state.
         * @param {string} source Source text to analyze.
         * @param {object} state Current visualizer state.
         * @returns {object} Diagnostics, autofixed output, and annotations.
         */
        analyze(source, state) {
            return lintSample(source, state);
        }
    };
}
