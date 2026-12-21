import Prism from "prismjs";
import "prismjs/components/prism-javascript.js";


/**
 * Escapes and syntax-highlights JavaScript source for the code preview.
 * @param {*} source Source value to highlight.
 * @returns {string} Prism-generated HTML markup.
 */
export function highlightJavaScript(source) {
    return Prism.highlight(String(source), Prism.languages.javascript, "javascript");
}
