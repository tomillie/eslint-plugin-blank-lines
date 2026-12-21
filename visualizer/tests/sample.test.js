import assert from "node:assert/strict";
import test from "node:test";

import { Linter } from "eslint";

import plugin from "../../index.js";
import { highlightJavaScript } from "../src/highlight.js";
import { SAMPLE_FILES, SAMPLE_SOURCE, SAMPLES } from "../src/sample.js";


const linter = new Linter();
const languageOptions = { ecmaVersion: "latest", sourceType: "module" };
const supportedForms = {
    imports: ["after", "between"],
    exports: ["around", "between"],
    functions: ["around"],
    classes: ["around"],
    blocks: ["around"],
    returns: ["before"],
    constructor: ["before"],
    "test-calls": ["between"],
    "class-methods": ["between"],
    "class-fields": ["between"],
    "top-level-variables": ["between"],
    anything: ["between"]
};


function verify(source, entry) {
    const rule = ["error", [entry]];
    const config = [{
        languageOptions,
        plugins: { "blank-lines": plugin },
        rules: { "blank-lines/spacing": rule }
    }];

    const messages = linter.verify(source, config);
    const result = linter.verifyAndFix(source, config);

    return { ...result, messages };
}


function contentLineCount(source) {
    const lines = source.split("\n");

    return lines.at(-1) === "" ? lines.length - 1 : lines.length;
}


test("exports three concise samples that parse and retain compatibility aliases", () => {
    assert.deepEqual(SAMPLES.map(({ id, name }) => ({ id, name })), [
        { id: "example", name: "example.js" },
        { id: "repository", name: "repository.js" },
        { id: "repository-test", name: "repository.test.js" }
    ]);
    assert.equal(SAMPLE_FILES, SAMPLES);
    assert.equal(SAMPLE_SOURCE, SAMPLES[0].source);

    for (const sample of SAMPLES) {
        const lineCount = contentLineCount(sample.source);
        const messages = linter.verify(sample.source, [{ languageOptions }]);

        assert.ok(lineCount > 0 && lineCount < 55, `${sample.id}: ${lineCount} lines`);
        assert.ok(lineCount < 135 / 2, `${sample.id} is substantially shorter than 135 lines`);
        const lines = sample.source.split("\n");
        assert.deepEqual(lines.slice(0, -1).filter((line) => line.trim() === ""), [], `${sample.id} contains a blank line`);
        assert.deepEqual(messages, [], sample.id);
    }
});


test("samples represent the required JavaScript and test constructs", () => {
    const source = SAMPLES.map((sample) => sample.source).join("\n");
    const patterns = [
        /^import /m,
        /^export /m,
        /^(?:async )?function /m,
        /=>/,
        /^class /m,
        /= class\b/,
        /^ {4}constructor\(/m,
        /^ {4}static \{/m,
        /^ {4}(?:static )?\w+ =/m,
        /^ {4}\w+\(/m,
        /^\s+return /m,
        /^\s*if \(/m,
        /^\s*for \(/m,
        /^\s*try \{/m,
        /^\s*switch \(/m,
        /^describe\(/m,
        /^ {4}it\(/m,
        /^ {4}test\(/m
    ];

    for (const pattern of patterns) {
        assert.match(source, pattern);
    }

    assert.equal((SAMPLES[0].source.match(/^\s*for \(/gm) ?? []).length, 1);
    assert.ok(SAMPLES[0].source.includes('const template = `first\nsecond`;'));
});


test("every supported rule form detects and autofixes sample spacing", () => {
    for (const [keyword, forms] of Object.entries(supportedForms)) {
        for (const form of forms) {
            const samples = keyword === "anything"
                ? [{ ...SAMPLES[0], source: SAMPLES[0].source.replace("\n", "\n\n") }]
                : SAMPLES;
            const entry = keyword === "anything"
                ? { between: keyword, max: 0 }
                : { [form]: keyword, exact: 1 };
            const results = samples.map((sample) => ({
                sample: sample.id,
                source: sample.source,
                ...verify(sample.source, entry)
            }));
            const changes = results.filter((result) => result.messages.length > 0);

            assert.ok(changes.length > 0, `${form}: ${keyword} has no matching sample spacing`);
            assert.equal(changes.every((result) => result.output !== result.source), true, `${form}: ${keyword} did not autofix`);
            assert.equal(results.some((result) => result.messages.some((message) => message.fatal)), false, `${form}: ${keyword}`);
            assert.equal(results.every((result) => result.messages.every((message) => message.ruleId === "blank-lines/spacing")), true);
        }
    }
});


test("highlighting supports full source and independent lines with token markup", () => {
    const fullSource = highlightJavaScript(SAMPLES[0].source);
    const isolatedLine = highlightJavaScript('return "value";');

    assert.match(fullSource, /<span class="token keyword">import<\/span>/);
    assert.match(fullSource, /<span class="token string"/);
    assert.match(isolatedLine, /<span class="token keyword">return<\/span>/);
    assert.match(isolatedLine, /<span class="token string">"value"<\/span>/);
    assert.equal(highlightJavaScript(""), "");
});


test("highlighting escapes HTML-like source instead of injecting it", () => {
    const source = 'const html = "</span><img src=x onerror=alert(1)> & text";';
    const output = highlightJavaScript(source);
    const withoutPrismTags = output.replace(/<\/?span[^>]*>/g, "");

    assert.match(output, /<span class="token keyword">const<\/span>/);
    assert.ok(output.includes("&lt;/span>&lt;img src=x onerror=alert(1)> &amp; text"));
    assert.doesNotMatch(output, /<img/);
    assert.doesNotMatch(withoutPrismTags, /</);
});
