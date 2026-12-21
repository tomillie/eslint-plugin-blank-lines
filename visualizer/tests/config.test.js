import assert from "node:assert/strict";
import test from "node:test";

import plugin, { presets } from "../../index.js";
import {
    KEYWORDS,
    createAllSupportedState,
    createEntry,
    createInitialState,
    createLinterConfig,
    createPresetState,
    generateFlatConfig,
    getRuleOptions,
    validateState
} from "../src/config.js";
import { lintSample } from "../src/lint.js";
import { annotatePreviewRows, createPreviewDiff, summarizeDiff } from "../src/preview.js";
import { SAMPLES } from "../src/sample.js";
import { highlightJavaScript } from "../src/highlight.js";
import { Linter } from "eslint";


test("unconfigured entries are omitted and severity off exports no plugin config", () => {
    const state = createInitialState();

    assert.deepEqual(state.entries, []);
    assert.deepEqual(getRuleOptions(state), { entries: [], options: undefined });
    assert.match(generateFlatConfig(state), /"blank-lines\/spacing": \[\s*"error",\s*\[\s*\]\s*\]/);

    state.severity = "off";
    assert.equal(generateFlatConfig(state), "export default [];\n");
    assert.equal(createLinterConfig(state, plugin)[0].rules, undefined);
});


test("every supported keyword and form can be enabled and linted", () => {
    const state = createAllSupportedState();
    const expected = Object.values(KEYWORDS).reduce((count, definition) => count + definition.forms.length, 0);

    assert.equal(state.entries.length, expected);
    assert.equal(validateState(state).valid, true);

    for (const sample of SAMPLES) {
        const result = lintSample(sample.source, state);
        assert.equal(result.diagnostics.some((message) => message.fatal), false, sample.id);
        assert.equal(result.messages.some((message) => message.fatal), false, sample.id);
    }
});


test("new entries are enabled and non-around entries retain one construct", () => {
    assert.equal(createEntry().enabled, true);
    assert.deepEqual(createEntry({ form: "between", keywords: ["imports", "exports"] }).keywords, ["imports"]);
    assert.deepEqual(createEntry({ form: "around", keywords: ["functions", "classes"] }).keywords, ["functions", "classes"]);
});


test("around arrays, ranges, and custom test names survive config generation", () => {
    const state = createInitialState();
    state.entries = [createEntry({
        enabled: true,
        form: "around",
        keywords: ["functions", "classes"],
        countMode: "range",
        min: 1,
        max: 2
    })];
    state.testCallNamesEnabled = true;
    state.testCallNames = "spec, suite";

    assert.deepEqual(getRuleOptions(state), {
        entries: [{ around: ["functions", "classes"], min: 1, max: 2 }],
        options: { testCallNames: ["spec", "suite"] }
    });

    const config = generateFlatConfig(state);
    assert.match(config, /around: \[\s*"functions",\s*"classes"\s*\]/);
    assert.match(config, /testCallNames: \[\s*"spec",\s*"suite"\s*\]/);

    const exported = awaitImportConfig(config);
    assert.deepEqual(exported[0].rules["blank-lines/spacing"], ["error", getRuleOptions(state).entries, getRuleOptions(state).options]);
    assert.match(config, /\n {6}\]\n {4}\}/);
    assert.doesNotMatch(config, /\n {8}\]\n {4}\}/);
});


test("exports the dedicated before-constructor option", () => {
    const state = createInitialState();
    state.entries = [createEntry({
        form: "before",
        keywords: ["constructor"],
        countMode: "exact",
        exact: 1
    })];

    assert.equal(validateState(state).valid, true);
    assert.deepEqual(getRuleOptions(state).entries, [{ before: "constructor", exact: 1 }]);
    assert.match(generateFlatConfig(state), /before: "constructor"/);
});


test("invalid ranges, global maximum conflicts, and duplicate test names block export", () => {
    const state = createInitialState();
    state.entries = [
        createEntry({ enabled: true, form: "between", keywords: ["anything"], countMode: "max", max: 1 }),
        createEntry({ enabled: true, form: "around", keywords: ["functions"], countMode: "exact", exact: 2 })
    ];

    assert.equal(validateState(state).valid, false);
    assert.equal(generateFlatConfig(state), null);

    state.entries = [createEntry({ enabled: true, form: "around", keywords: ["functions"], countMode: "range", min: 3, max: 2 })];
    assert.equal(validateState(state).valid, false);

    state.entries = [createEntry({ enabled: true, form: "around", keywords: ["functions"], countMode: "exact", exact: "" })];
    assert.equal(validateState(state).valid, false);

    state.entries = [];
    state.testCallNamesEnabled = true;
    state.testCallNames = "spec, spec";
    assert.equal(validateState(state).valid, false);

    state.testCallNames = "";
    assert.equal(validateState(state).valid, true);
    assert.deepEqual(getRuleOptions(state).options, { testCallNames: [] });
});


test("every duplicate global Anything entry after the first is reported", () => {
    const state = createInitialState();
    state.entries = Array.from({ length: 3 }, () => createEntry({
        form: "between",
        keywords: ["anything"],
        countMode: "max"
    }));

    assert.deepEqual(validateState(state).errors, [
        "",
        "Only one Anything entry is allowed.",
        "Only one Anything entry is allowed."
    ]);
});


test("real linting inserts and removes only blank lines", () => {
    const state = createInitialState();
    state.entries = [createEntry({
        enabled: true,
        form: "between",
        keywords: ["top-level-variables"],
        countMode: "exact",
        exact: 1
    })];

    const source = "const first = 1;\n\n\nconst second = 2;\n";
    const result = lintSample(source, state);

    assert.equal(result.output, "const first = 1;\n\nconst second = 2;\n");
    assert.deepEqual(result.messages, []);

    const diff = createPreviewDiff(source, result.output);
    assert.equal(diff.removed, 1);
    assert.equal(summarizeDiff(diff), "1 blank line removed");
});


test("blank-line-free input marks every inserted blank line as added", () => {
    const diff = createPreviewDiff("a\nb\n", "a\n\n\nb\n");
    const blankRows = diff.rows.filter((row) => row.blank);

    assert.equal(diff.added, 2);
    assert.deepEqual(blankRows.map((row) => row.type), ["added", "added"]);
    assert.equal(diff.rows.at(-1).text, "b");
});


test("matched constraints annotate real rows and add one illustrative row per zero-minimum gap", () => {
    const source = "const first = 1;\nconst second = 2;\nconst third = 3;\n";
    const inserted = createPreviewDiff(source, "const first = 1;\n\n\nconst second = 2;\nconst third = 3;\n").rows;
    const unchanged = createPreviewDiff(source, source).rows;

    const insertedRows = annotatePreviewRows(inserted, [
        { line: 2, previousLine: 1, min: 2, max: 3 }
    ]);
    assert.equal(insertedRows.filter((row) => row.showConstraint).length, 1);
    assert.equal(insertedRows.find((row) => row.showConstraint).blank, true);
    assert.equal(insertedRows.filter((row) => row.blank).length, 2);
    assert.equal(insertedRows.some((row) => row.illustrative), false);

    const zeroRows = annotatePreviewRows(unchanged, [
        { line: 2, previousLine: 1, min: 0, max: 2 },
        { line: 3, previousLine: 2, min: 0, max: 2 }
    ]);
    assert.equal(zeroRows.filter((row) => row.illustrative).length, 2);
    assert.equal(zeroRows.filter((row) => row.showConstraint).length, 2);
    assert.deepEqual(zeroRows.map((row) => row.outputLine), [1, 2, 3, 4, 5]);
    assert.deepEqual(zeroRows.map((row) => row.text), [
        "const first = 1;", "", "const second = 2;", "", "const third = 3;"
    ]);
    const mixedRows = annotatePreviewRows(
        createPreviewDiff(source, "const first = 1;\n\nconst second = 2;\nconst third = 3;\n").rows,
        [
            { line: 2, previousLine: 1, min: 0, max: 2 },
            { line: 3, previousLine: 2, min: 0, max: 2 }
        ]
    );
    assert.equal(mixedRows.filter((row) => row.illustrative).length, 1);
    assert.deepEqual(mixedRows.map((row) => row.outputLine), [1, 2, 3, 4, 5]);
    assert.equal(unchanged[1].outputLine, 2);
    assert.equal(annotatePreviewRows(unchanged, [{ line: 2, exact: 1 }]).some((row) => row.showConstraint), false);
});


test("three shorter samples parse and collectively cover every construct category", () => {
    const linter = new Linter();
    assert.deepEqual(SAMPLES.map((sample) => sample.name), ["example.js", "repository.js", "repository.test.js"]);

    for (const sample of SAMPLES) {
        assert.ok(sample.source.split("\n").length < 70, sample.id);
        const messages = linter.verify(sample.source, [{ languageOptions: { ecmaVersion: "latest", sourceType: "module" } }]);
        assert.deepEqual(messages, [], sample.id);
    }

    const source = SAMPLES.map((sample) => sample.source).join("\n");

    for (const pattern of [/^import /m, /^export /m, /^(?:async )?function /m, /^class /m, /class extends/m, /^\s*if \(/m, /^\s+return /m, /^describe\(/m, /^\s{4}\w+ =/m, /^const cache/m, /static \{/m, /for \(const key of cache\.keys\(\)/m]) {
        assert.match(source, pattern);
    }
});


test("all presets round-trip and unchanged presets export their named config", () => {
    for (const [name, entries] of Object.entries(presets)) {
        const state = createPresetState(name);
        assert.equal(state.preset, name);
        assert.equal(state.severity, "warn");
        assert.deepEqual(getRuleOptions(state).entries, entries);
        assert.ok(state.entries.every((entry) => entry.enabled && !entry.expanded));
        assert.equal(generateFlatConfig(state), `import blankLines from "eslint-plugin-blank-lines";\n\nexport default [blankLines.configs.${name}];\n`);

        state.entries[0].expanded = true;
        assert.match(generateFlatConfig(state), new RegExp(`blankLines\\.configs\\.${name}`));
        state.entries[0].enabled = false;
        const customized = generateFlatConfig(state);
        assert.ok(customized);
        assert.doesNotMatch(customized, /blankLines\.configs/);
    }
});


test("new rules are expanded independently from enabled state", () => {
    const entry = createEntry({ enabled: true, expanded: true });
    assert.equal(entry.enabled, true);
    assert.equal(entry.expanded, true);
    entry.enabled = false;
    assert.equal(entry.expanded, true);
});


test("JavaScript highlighting emits tokens and escapes source", () => {
    const highlighted = highlightJavaScript('const value = "<script>"; // note');
    assert.match(highlighted, /token keyword/);
    assert.match(highlighted, /token string/);
    assert.match(highlighted, /&lt;script>/);
    assert.doesNotMatch(highlighted, /<script>/);
});


function awaitImportConfig(source) {
    const transformed = source
        .replace('import blankLines from "eslint-plugin-blank-lines";', "const blankLines = globalThis.__blankLinesPlugin;")
        .replace("export default", "return");
    globalThis.__blankLinesPlugin = plugin;
    const result = new Function(transformed)();
    delete globalThis.__blankLinesPlugin;

    return result;
}
