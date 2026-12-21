import { Linter } from "eslint";
import assert from "node:assert/strict";
import test from "node:test";

import packageJson from "../package.json" with { type: "json" };
import plugin, { presets } from "../index.js";


const linter = new Linter();


function getConfig(entries = [], ruleSeverity = "error", options) {
    const rule = [ruleSeverity, entries];

    if (options !== undefined) {
        rule.push(options);
    }

    return [
        {
            languageOptions: {
                ecmaVersion: "latest",
                sourceType: "module",
                parserOptions: {
                    ecmaFeatures: {
                        jsx: true
                    }
                }
            },
            plugins: {
                "blank-lines": plugin
            },
            rules: {
                "blank-lines/spacing": rule
            }
        }
    ];
}


function verifyAndFix(source, entries, ruleSeverity = "error", options) {
    return linter.verifyAndFix(source, getConfig(entries, ruleSeverity, options));
}


test("exports a flat-config-compatible plugin and rule", () => {
    assert.equal(plugin.meta.name, "eslint-plugin-blank-lines");
    assert.equal(plugin.meta.version, packageJson.version);
    assert.equal(plugin.rules.spacing.meta.type, "layout");
    assert.equal(plugin.rules.spacing.meta.fixable, "whitespace");
});


test("exports four presets as usable flat configs", () => {
    assert.deepEqual(Object.keys(presets), ["spacious", "conventional", "flexible", "minimal"]);

    for (const [name, entries] of Object.entries(presets)) {
        assert.equal(plugin.configs[name].name, `blank-lines/${name}`);
        assert.equal(plugin.configs[name].plugins["blank-lines"], plugin);
        assert.deepEqual(plugin.configs[name].rules["blank-lines/spacing"], ["warn", entries]);
        assert.ok(entries.some((entry) => entry.before === "returns"));
    }
});


test("presets enforce return spacing while leaving first returns at the block boundary", () => {
    const source = "function helper() {\n    const value = 1;\n    return value;\n}\n\nfunction first() {\n    return 1;\n}\n\nfunction outer() {\n    function inner() {}\n    return inner;\n}\n";

    for (const name of Object.keys(presets)) {
        const result = linter.verifyAndFix(source, [plugin.configs[name]]);

        assert.ok(result.output.includes("const value = 1;\n\n    return value;"), name);
        assert.ok(result.output.includes("function first() {\n    return 1;\n}"), name);
        assert.ok(result.output.includes("function inner() {}\n\n    return inner;"), name);
        assert.deepEqual(result.messages, [], name);
    }
});


test("spacious preset adds one blank line around blocks", () => {
    const source = "const enabled = true;\nif (enabled) {\n    run();\n}\nrun();\n";
    const expected = "const enabled = true;\n\nif (enabled) {\n    run();\n}\n\nrun();\n";
    const result = linter.verifyAndFix(source, [plugin.configs.spacious]);

    assert.ok(presets.spacious.some((entry) => entry.around === "blocks" && entry.exact === 1));
    assert.equal(result.output, expected);
    assert.deepEqual(result.messages, []);
});


test("exports an opt-in compatibility config without enabling spacing", () => {
    const source = "function first() {}\nfunction second() {}\n";

    assert.equal(plugin.configs.exclusive.plugins, undefined);
    assert.deepEqual(linter.verify(source, [plugin.configs.exclusive]), []);
});


test("exclusive config prevents circular fixes with core rule namespaces", () => {
    const source = "function first() {}\nfunction second() {}\n";
    const expected = "function first() {}\n\n\nfunction second() {}\n";

    for (const ruleId of ["no-multiple-empty-lines", "@/no-multiple-empty-lines"]) {
        const result = linter.verifyAndFix(source, [
            plugin.configs.spacious,
            { rules: { [ruleId]: ["error", { max: 1 }] } },
            plugin.configs.exclusive
        ]);

        assert.equal(result.output, expected, ruleId);
        assert.deepEqual(result.messages, [], ruleId);
    }
});


test("exclusive config disables a registered namespaced rule", () => {
    const stylistic = {
        rules: {
            "no-multiple-empty-lines": {
                create(context) {
                    return {
                        Program(node) {
                            context.report({ node, message: "Conflicting spacing rule" });
                        }
                    };
                }
            }
        }
    };
    const enabledConfig = {
        plugins: { "@stylistic": stylistic },
        rules: { "@stylistic/no-multiple-empty-lines": "error" }
    };

    assert.equal(linter.verify("const value = 1;", [enabledConfig]).length, 1);
    assert.deepEqual(
        linter.verify("const value = 1;", [enabledConfig, plugin.configs.exclusive]),
        []
    );
});


test("exclusive config leaves Prettier and sorters under consumer control", () => {
    const rule = {
        create(context) {
            return {
                Program(node) {
                    context.report({ node, message: "External formatting rule" });
                }
            };
        }
    };
    const externalConfig = {
        plugins: {
            prettier: { rules: { prettier: rule } },
            "simple-import-sort": { rules: { exports: rule } }
        },
        rules: {
            "prettier/prettier": "error",
            "simple-import-sort/exports": "error"
        }
    };
    const messages = linter.verify("export const value = 1;", [
        externalConfig,
        plugin.configs.exclusive
    ]);

    assert.deepEqual(messages.map(({ ruleId }) => ruleId), [
        "prettier/prettier",
        "simple-import-sort/exports"
    ]);
});


test("does not enforce spacing without entries", () => {
    const source = "function first() {}\nfunction second() {}\n";

    assert.deepEqual(linter.verify(source, getConfig()), []);
});


test("handles empty and whitespace-only files with a global maximum", () => {
    const entries = [{ between: "anything", max: 0 }];

    assert.deepEqual(linter.verify("", getConfig(entries)), []);
    assert.equal(verifyAndFix("\n\n", entries).output, "");
});


test("enforces spacing after the complete import section", () => {
    const entries = [{ after: "imports", exact: 2 }];
    const input = "import first from \"first\";\nimport second from \"second\";\nconst value = first;\n";
    const expected = "import first from \"first\";\nimport second from \"second\";\n\n\nconst value = first;\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, expected);
    assert.deepEqual(result.messages, []);
});


test("after imports only checks the initial import section", () => {
    const entries = [{ after: "imports", exact: 1 }];
    const input = "import first from \"first\";\nconst value = first;\nimport second from \"second\";\nconst after = 2;\n";
    const expected = "import first from \"first\";\n\nconst value = first;\nimport second from \"second\";\nconst after = 2;\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, expected);
    assert.deepEqual(result.messages, []);
});


test("optionally enforces spacing between imports", () => {
    const entries = [{ between: "imports", exact: 1 }];
    const input = "import first from \"first\";\nimport second from \"second\";\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, "import first from \"first\";\n\nimport second from \"second\";\n");
    assert.deepEqual(result.messages, []);
});


test("checks both sides of functions and function variables", () => {
    const entries = [{ around: "functions", exact: 1 }];
    const input = "const before = 1;\nconst helper = () => {};\nconst after = 2;\n";
    const expected = "const before = 1;\n\nconst helper = () => {};\n\nconst after = 2;\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, expected);
    assert.deepEqual(result.messages, []);
});


test("does not classify class methods as standalone functions", () => {
    const entries = [{ around: "functions", exact: 2 }];
    const source = "class Example {\n    first() {}\n    second() {}\n}\n";

    assert.deepEqual(linter.verify(source, getConfig(entries)), []);
});


test("supports arrays and first-match precedence for around entries", () => {
    const entries = [
        { around: ["classes"], exact: 1 },
        { around: ["functions"], exact: 2 }
    ];
    const input = "function first() {}\nclass Example {}\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, "function first() {}\n\nclass Example {}\n");
    assert.deepEqual(result.messages, []);
});


test("checks exports separately from functions and classes", () => {
    const entries = [{ around: "exports", exact: 1 }];
    const input = "const value = 1;\nexport const result = value;\nconst after = 2;\n";
    const expected = "const value = 1;\n\nexport const result = value;\n\nconst after = 2;\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, expected);
    assert.deepEqual(result.messages, []);
});


test("checks spacing between adjacent exports", () => {
    const entries = [{ between: "exports", max: 1 }];
    const input = "export const first = 1;\n\n\nexport const second = 2;\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, "export const first = 1;\n\nexport const second = 2;\n");
    assert.deepEqual(result.messages, []);
});


test("checks loops, conditionals, and try statements as blocks", () => {
    const entries = [{ around: "blocks", exact: 1 }];
    const input = "const before = 1;\nif (before) {\n    console.log(before);\n}\nconst after = 2;\n";
    const expected = "const before = 1;\n\nif (before) {\n    console.log(before);\n}\n\nconst after = 2;\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, expected);
    assert.deepEqual(result.messages, []);
});


test("checks around blocks inside arbitrary nested statement lists", () => {
    const entries = [{ around: "blocks", exact: 1 }];
    const input = "function helper() {\n    const before = 1;\n    if (before) {\n        console.log(before);\n    }\n    const after = 2;\n}\n";
    const expected = "function helper() {\n    const before = 1;\n\n    if (before) {\n        console.log(before);\n    }\n\n    const after = 2;\n}\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, expected);
    assert.deepEqual(result.messages, []);
});


test("does not add around-block spacing at the start or end of a nested body", () => {
    const entries = [{ around: "blocks", exact: 1 }];
    const source = "function helper() {\n    if (ready) {\n        work();\n    }\n}\n";

    assert.deepEqual(linter.verify(source, getConfig(entries)), []);
});


test("checks around functions and classes in nested statement lists", () => {
    const entries = [{ around: ["functions", "classes"], exact: 1 }];
    const input = "function helper() {\n" +
        "    function nested() {}\n" +
        "    const nestedArrow = () => {};\n" +
    "    const nestedFunction = function () {};\n" +
        "    class Nested {}\n" +
        "    const NestedClass = class {};\n" +
        "    {\n" +
        "        function blockFunction() {}\n" +
        "        const blockArrow = () => {};\n" +
        "        class BlockClass {}\n" +
        "        const BlockClassValue = class {};\n" +
        "    }\n" +
        "}\n";
    const expected = "function helper() {\n" +
        "    function nested() {}\n" +
        "\n" +
        "    const nestedArrow = () => {};\n" +
        "\n" +
        "    const nestedFunction = function () {};\n" +
        "\n" +
        "    class Nested {}\n" +
        "\n" +
        "    const NestedClass = class {};\n" +
        "\n" +
        "    {\n" +
        "        function blockFunction() {}\n" +
        "\n" +
        "        const blockArrow = () => {};\n" +
        "\n" +
        "        class BlockClass {}\n" +
        "\n" +
        "        const BlockClassValue = class {};\n" +
        "    }\n" +
        "}\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, expected);
    assert.deepEqual(result.messages, []);
});


test("checks around functions and classes in switch cases and static blocks", () => {
    const entries = [{ around: ["functions", "classes"], exact: 1 }];
    const input = "class Example {\n" +
        "    static {\n" +
        "        function staticFunction() {}\n" +
        "        const staticArrow = () => {};\n" +
        "        class StaticClass {}\n" +
        "        const StaticClassValue = class {};\n" +
        "    }\n" +
        "\n" +
        "    method(value) {\n" +
        "        switch (value) {\n" +
        "            case 1:\n" +
        "                function caseFunction() {}\n" +
        "                const caseArrow = () => {};\n" +
        "                class CaseClass {}\n" +
        "                const CaseClassValue = class {};\n" +
        "                break;\n" +
        "            default:\n" +
        "                break;\n" +
        "        }\n" +
        "    }\n" +
        "}\n";
    const expected = "class Example {\n" +
        "    static {\n" +
        "        function staticFunction() {}\n" +
        "\n" +
        "        const staticArrow = () => {};\n" +
        "\n" +
        "        class StaticClass {}\n" +
        "\n" +
        "        const StaticClassValue = class {};\n" +
        "    }\n" +
        "\n" +
        "    method(value) {\n" +
        "        switch (value) {\n" +
        "            case 1:\n" +
        "                function caseFunction() {}\n" +
        "\n" +
        "                const caseArrow = () => {};\n" +
        "\n" +
        "                class CaseClass {}\n" +
        "\n" +
        "                const CaseClassValue = class {};\n" +
        "\n" +
        "                break;\n" +
        "            default:\n" +
        "                break;\n" +
        "        }\n" +
        "    }\n" +
        "}\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, expected);
    assert.deepEqual(result.messages, []);
});


test("preserves first-match precedence for functions and classes in nested lists", () => {
    const entries = [
        { around: "classes", exact: 2 },
        { around: "functions", exact: 1 }
    ];
    const input = "function outer() {\n" +
        "    function first() {}\n" +
        "    class Example {}\n" +
        "    function last() {}\n" +
        "}\n";
    const expected = "function outer() {\n" +
        "    function first() {}\n" +
        "\n" +
        "\n" +
        "    class Example {}\n" +
        "\n" +
        "\n" +
        "    function last() {}\n" +
        "}\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, expected);
    assert.deepEqual(result.messages, []);
});


test("checks around blocks inside top-level bare blocks", () => {
    const entries = [{ around: "blocks", exact: 1 }];
    const input = "{\n    if (ready) {\n        work();\n    }\n    after();\n}\n";
    const expected = "{\n    if (ready) {\n        work();\n    }\n\n    after();\n}\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, expected);
    assert.deepEqual(result.messages, []);
});


test("checks around blocks inside static blocks", () => {
    const entries = [{ around: "blocks", exact: 1 }];
    const input = "class Example {\n    static {\n        if (ready) {\n            work();\n        }\n        after();\n    }\n}\n";
    const expected = "class Example {\n    static {\n        if (ready) {\n            work();\n        }\n\n        after();\n    }\n}\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, expected);
    assert.deepEqual(result.messages, []);
});


test("does not treat function or class bodies as blocks", () => {
    const entries = [{ around: "blocks", exact: 2 }];
    const source = "const before = 1;\nfunction helper() {}\nclass Example {}\nconst after = 2;\n";

    assert.deepEqual(linter.verify(source, getConfig(entries)), []);
});


test("checks around blocks in switch case statement lists", () => {
    const entries = [{ around: "blocks", exact: 1 }];
    const input = "function helper(value) {\n    switch (value) {\n        case 1:\n            if (value) {\n                work();\n            }\n            break;\n    }\n}\n";
    const expected = "function helper(value) {\n    switch (value) {\n        case 1:\n            if (value) {\n                work();\n            }\n\n            break;\n    }\n}\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, expected);
    assert.deepEqual(result.messages, []);
});


test("checks test calls at the top level and inside test callbacks", () => {
    const entries = [{ between: "test-calls", min: 1, max: 2 }];
    const tooClose = verifyAndFix("test(\"first\", () => {});\ntest(\"second\", () => {});\n", entries);
    const tooFar = verifyAndFix(
        "describe(\"suite\", () => {\n    test(\"first\", () => {});\n\n\n\ntest(\"second\", () => {});\n});\n",
        entries
    );

    assert.equal(tooClose.output, "test(\"first\", () => {});\n\ntest(\"second\", () => {});\n");
    assert.equal(
        tooFar.output,
        "describe(\"suite\", () => {\n    test(\"first\", () => {});\n\n\ntest(\"second\", () => {});\n});\n"
    );
    assert.deepEqual(tooClose.messages, []);
    assert.deepEqual(tooFar.messages, []);
});


test("supports custom test-call names in the second options object", () => {
    const entries = [{ between: "test-calls", exact: 1 }];
    const source = "spec(\"first\", () => {});\nspec(\"second\", () => {});\n";
    const result = verifyAndFix(source, entries, "error", { testCallNames: ["spec"] });

    assert.equal(result.output, "spec(\"first\", () => {});\n\nspec(\"second\", () => {});\n");
    assert.deepEqual(result.messages, []);
});


test("checks adjacent class methods without checking method-field pairs", () => {
    const entries = [{ between: "class-methods", exact: 1 }];
    const input = "class Example {\n    first() {}\n    second() {}\n    value = 1;\n}\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, "class Example {\n    first() {}\n\n    second() {}\n    value = 1;\n}\n");
    assert.deepEqual(result.messages, []);
});


test("checks spacing before constructors after another class member", () => {
    const entries = [{ before: "constructor", exact: 1 }];
    const input = "class Example {\n    value = 1;\n    constructor() {\n        this.value = 2;\n    }\n    method() {}\n}\n";
    const expected = "class Example {\n    value = 1;\n\n    constructor() {\n        this.value = 2;\n    }\n    method() {}\n}\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, expected);
    assert.deepEqual(result.messages, []);
    assert.equal(verifyAndFix(input, [{ around: "blocks", exact: 1 }]).output, input);
});


test("ignores a first-member constructor when constructor spacing is configured", () => {
    const entries = [{ before: "constructor", exact: 1 }];
    const source = "class Example {\n\n    constructor() {}\n    method() {}\n}\n";

    assert.deepEqual(linter.verify(source, getConfig(entries)), []);
    assert.equal(verifyAndFix(source, entries).output, source);
});


test("keeps constructors out of adjacent class-method groups", () => {
    const entries = [
        { before: "constructor", exact: 1 },
        { between: "class-methods", exact: 2 }
    ];
    const input = "class Example {\n    before() {}\n    constructor() {}\n    first() {}\n    second() {}\n}\n";
    const expected = "class Example {\n    before() {}\n\n    constructor() {}\n    first() {}\n\n\n    second() {}\n}\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, expected);
    assert.deepEqual(result.messages, []);
    assert.equal(linter.verify(expected, getConfig(entries)).length, 0);

    const constructorFirst = verifyAndFix(
        "class Example {\n    constructor() {}\n    first() {}\n    second() {}\n}\n",
        [{ between: "class-methods", exact: 2 }]
    );
    assert.equal(
        constructorFirst.output,
        "class Example {\n    constructor() {}\n    first() {}\n\n\n    second() {}\n}\n"
    );
});


test("checks adjacent class fields", () => {
    const entries = [{ between: "class-fields", exact: 1 }];
    const input = "class Example {\n    first = 1;\n    second = 2;\n    method() {}\n}\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, "class Example {\n    first = 1;\n\n    second = 2;\n    method() {}\n}\n");
    assert.deepEqual(result.messages, []);
});


test("checks adjacent top-level const, let, and var declarations", () => {
    const entries = [{ between: "top-level-variables", max: 1 }];
    const input = "const first = 1;\n\n\nlet second = 2;\n\n\nvar third = 3;\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, "const first = 1;\n\nlet second = 2;\n\nvar third = 3;\n");
    assert.deepEqual(result.messages, []);
});


test("checks functions inside test callbacks but not top-level variables", () => {
    const entries = [
        { around: "functions", exact: 2 },
        { between: "top-level-variables", max: 1 }
    ];
    const input = "describe(\"suite\", () => {\n    const first = 1;\n\n\n    const second = 2;\n    function helper() {}\n});\n";
    const result = verifyAndFix(input, entries);

    assert.equal(
        result.output,
        "describe(\"suite\", () => {\n    const first = 1;\n\n\n    const second = 2;\n\n\n    function helper() {}\n});\n"
    );
    assert.deepEqual(result.messages, []);
});


test("checks returns independently in each immediate containing body", () => {
    const entries = [{ before: "returns", exact: 1 }];
    const source = "function doSomething() {\n    const x = this.j;\n\n    if (something === 42) {\n        return 42;\n    }\n\n    return 24;\n}\n";

    assert.deepEqual(linter.verify(source, getConfig(entries)), []);
    assert.equal(verifyAndFix(source, entries).output, source);
});


test("requires exactly zero blank lines before a return that starts its body", () => {
    const entries = [{ before: "returns", exact: 1 }];
    const input = "function only() {\n\n    return 42;\n}\n\nfunction nested(value) {\n    if (value) {\n\n        return value;\n    }\n}\n";
    const expected = "function only() {\n    return 42;\n}\n\nfunction nested(value) {\n    if (value) {\n        return value;\n    }\n}\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, expected);
    assert.deepEqual(result.messages, []);
});


test("inserts configured spacing before later nested returns", () => {
    const entries = [{ before: "returns", exact: 2 }];
    const input = "function helper(value) {\n    if (value) {\n        const result = value;\n        return result;\n    }\n    return 0;\n}\n";
    const expected = "function helper(value) {\n    if (value) {\n        const result = value;\n\n\n        return result;\n    }\n\n\n    return 0;\n}\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, expected);
    assert.deepEqual(result.messages, []);
});


test("handles first returns in switch cases including default", () => {
    const entries = [{ before: "returns", exact: 1 }];
    const input = "function helper(value) {\n    switch (value) {\n        case { nested: true }:\n\n            return 1;\n        default:\n            const result = 2;\n            return result;\n    }\n}\n";
    const expected = "function helper(value) {\n    switch (value) {\n        case { nested: true }:\n            return 1;\n        default:\n            const result = 2;\n\n            return result;\n    }\n}\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, expected);
    assert.deepEqual(result.messages, []);
});


test("first matching around or return entry controls later returns without duplicate fixes", () => {
    for (const [keyword, construct] of [
        ["blocks", "if (value) { work(); }"],
        ["functions", "function inner() {}"],
        ["classes", "class Inner {}"]
    ]) {
        for (const wrapper of ["function outer(value)", "test('example', (value) =>"]) {
            const input = wrapper.startsWith("test")
                ? `${wrapper} {\n    ${construct}\n    return 1;\n});\n`
                : `${wrapper} {\n    ${construct}\n    return 1;\n}\n`;
            const around = { around: keyword, exact: 2 };
            const returns = { before: "returns", exact: 1 };

            for (const [entries, count, description] of [
                [[around], 2, `around ${keyword}`],
                [[around, returns], 2, `around ${keyword}`],
                [[returns, around], 1, "before returns"]
            ]) {
                const messages = linter.verify(input, getConfig(entries));
                const result = verifyAndFix(input, entries);
                const expected = input.replace(`${construct}\n    return`, `${construct}\n${"\n".repeat(count)}    return`);

                assert.equal(messages.length, 1, `${keyword} ${wrapper}`);
                assert.ok(messages[0].message.includes(description));
                assert.equal(result.output, expected);
                assert.deepEqual(result.messages, []);
                assert.equal(verifyAndFix(result.output, entries).fixed, false);
            }
        }
    }
});


test("first returns require zero spacing only when a return entry is configured", () => {
    const source = "function outer() {\n\n    return 1;\n}\n";
    const around = { around: "functions", exact: 2 };
    const returns = { before: "returns", exact: 1 };

    assert.equal(verifyAndFix(source, [around]).output, source);

    for (const entries of [[around, returns], [returns, around]]) {
        const messages = linter.verify(source, getConfig(entries));
        const result = verifyAndFix(source, entries);
        assert.equal(messages.length, 1);
        assert.equal(result.output, "function outer() {\n    return 1;\n}\n");
        assert.deepEqual(result.messages, []);
        assert.equal(verifyAndFix(result.output, entries).fixed, false);
    }
});


test("return gap precedence and global maximum share one diagnostic and converge", () => {
    const around = { around: "blocks", exact: 1 };
    const returns = { before: "returns", exact: 2 };
    const maximum = { between: "anything", max: 2 };
    const source = "function outer(value) {\n    if (value) { work(); }\n\n\n\n    return 1;\n}\n";

    for (const [entries, count] of [[[around, returns, maximum], 1], [[returns, around, maximum], 2]]) {
        const messages = linter.verify(source, getConfig(entries));
        const result = verifyAndFix(source, entries);
        assert.equal(messages.length, 1);
        assert.equal(result.output, source.replace("}\n\n\n\n    return", `}\n${"\n".repeat(count)}    return`));
        assert.deepEqual(result.messages, []);
        assert.equal(verifyAndFix(result.output, entries).fixed, false);
    }
});


test("keeps unrelated around rules active when return spacing is configured", () => {
    const entries = [
        { around: "functions", exact: 1 },
        { before: "returns", exact: 1 }
    ];
    const input = "function first() {\n    return 1;\n}\nfunction second() {\n    return 2;\n}\n";
    const expected = "function first() {\n    return 1;\n}\n\nfunction second() {\n    return 2;\n}\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, expected);
    assert.deepEqual(result.messages, []);
});


test("supports return spacing ranges and removes excess lines", () => {
    const entries = [{ before: "returns", min: 1, max: 2 }];
    const input = "function helper() {\n    const value = 1;\n\n\n\n    return value;\n}\n";
    const expected = "function helper() {\n    const value = 1;\n\n\n    return value;\n}\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, expected);
    assert.deepEqual(result.messages, []);
});


test("preserves comments and CRLF when fixing return spacing", () => {
    const entries = [{ before: "returns", exact: 1 }];
    const input = "function helper() {\r\n    const value = 1;\r\n    // Keep this comment\r\n    return value;\r\n}\r\n";
    const expected = "function helper() {\r\n    const value = 1;\r\n\r\n    // Keep this comment\r\n    return value;\r\n}\r\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, expected);
    assert.equal(/(^|[^\r])\n/.test(result.output), false);
    assert.deepEqual(result.messages, []);
});


test("applies a global maximum throughout the file", () => {
    const entries = [{ between: "anything", max: 2 }];
    const input = "const first = 1;\n\n\n\nfunction helper() {\n    const value = 2;\n\n\n\n    return value;\n}\n";
    const expected = "const first = 1;\n\n\nfunction helper() {\n    const value = 2;\n\n\n    return value;\n}\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, expected);
    assert.deepEqual(result.messages, []);
});


test("global maximum preserves a byte-order mark", () => {
    const entries = [{ between: "anything", max: 0 }];
    const input = "\uFEFFconst first = 1;\n\nconst second = 2;\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, "\uFEFFconst first = 1;\nconst second = 2;\n");
    assert.deepEqual(result.messages, []);
});


test("global maximum preserves templates, comments, and whitespace-only content lines", () => {
    const entries = [{ between: "anything", max: 0 }];
    const source = [
        "const template = `first",
        "",
        "second`;",
        "/* first",
        "",
        "second */",
        "const value = 1; // trailing",
        ""
    ].join("\n");
    const result = verifyAndFix(source, entries);

    assert.equal(result.output, source);
    assert.equal(result.fixed, false);
    assert.deepEqual(result.messages, []);
});


test("global maximum removes whitespace-only lines and trailing blank lines", () => {
    const entries = [{ between: "anything", max: 0 }];
    const input = "const first = 1;\n   \n\t\nconst second = 2;\n\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, "const first = 1;\nconst second = 2;\n");
    assert.deepEqual(result.messages, []);
});


test("preserves ECMAScript line endings when counting and fixing trailing and internal lines", () => {
    for (const lineEnding of ["\n", "\r\n", "\r", "\u2028", "\u2029"]) {
        const maximum = [{ between: "anything", max: 0 }];
        const clean = `const value = 1;${lineEnding}`;
        assert.deepEqual(linter.verify(clean, getConfig(maximum)), [], JSON.stringify(lineEnding));
        assert.equal(verifyAndFix(clean, maximum).fixed, false);

        for (const suffix of [lineEnding, `  ${lineEnding}`, "  "]) {
            const result = verifyAndFix(clean + suffix, maximum);
            assert.equal(result.output, clean, JSON.stringify(lineEnding));
            assert.deepEqual(result.messages, []);
            assert.equal(verifyAndFix(result.output, maximum).fixed, false);
        }

        const functions = [{ around: "functions", exact: 1 }];
        const input = `function a() {}${lineEnding}function b() {}${lineEnding}`;
        const expected = `function a() {}${lineEnding}${lineEnding}function b() {}${lineEnding}`;
        const inserted = verifyAndFix(input, functions);
        assert.equal(inserted.output, expected);
        assert.deepEqual(inserted.messages, []);
        assert.equal(verifyAndFix(inserted.output, functions).fixed, false);

        const excess = `function a() {}${lineEnding}${lineEnding}${lineEnding}function b() {}${lineEnding}`;
        const removed = verifyAndFix(excess, functions);
        assert.equal(removed.output, expected);
        assert.deepEqual(removed.messages, []);
        assert.equal(verifyAndFix(removed.output, functions).fixed, false);
    }
});


test("global maximum uses CRLF and preserves JSX text", () => {
    const entries = [{ between: "anything", max: 1 }];
    const input = "const view = (\r\n    <div>\r\n        first\r\n\r\n        second\r\n    </div>\r\n);\r\n\r\n\r\nconst after = 1;\r\n";
    const expected = "const view = (\r\n    <div>\r\n        first\r\n\r\n        second\r\n    </div>\r\n);\r\n\r\nconst after = 1;\r\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, expected);
    assert.equal(/(^|[^\r])\n/.test(result.output), false);
    assert.deepEqual(result.messages, []);
});


test("global maximum preserves comments between statements", () => {
    const entries = [{ between: "anything", max: 1 }];
    const input = "const first = 1;\n\n\n// Keep this comment\n\n\nconst second = 2;\n";
    const expected = "const first = 1;\n\n// Keep this comment\n\nconst second = 2;\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, expected);
    assert.deepEqual(result.messages, []);
});


test("applies specific entries and the global maximum independently", () => {
    const entries = [
        { around: "functions", exact: 2 },
        { between: "anything", max: 2 }
    ];
    const input = "function first() {}\nfunction second() {}\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, "function first() {}\n\n\nfunction second() {}\n");
    assert.deepEqual(result.messages, []);
});


test("combines each global excess run into one diagnostic and fix", () => {
    const entries = [{ between: "anything", max: 1 }];
    const input = "const first = 1;\n\n\n\n\nconst second = 2;\n";
    const messages = linter.verify(input, getConfig(entries));
    const result = verifyAndFix(input, entries);

    assert.equal(messages.length, 1);
    assert.equal(result.output, "const first = 1;\n\nconst second = 2;\n");
    assert.deepEqual(result.messages, []);
});


test("combines a minimum-only entry with a stricter global maximum", () => {
    const entries = [
        { around: "functions", min: 1 },
        { between: "anything", max: 1 }
    ];
    const input = "function first() {}\n\n\n\nfunction second() {}\n";
    const messages = linter.verify(input, getConfig(entries));
    const result = verifyAndFix(input, entries);

    assert.equal(messages.length, 1);
    assert.equal(result.output, "function first() {}\n\nfunction second() {}\n");
    assert.deepEqual(result.messages, []);
});


test("uses the stricter global maximum for specific maximum-only entries", () => {
    const entries = [
        { between: "top-level-variables", max: 3 },
        { between: "anything", max: 1 }
    ];
    const input = "const first = 1;\n\n\n\nconst second = 2;\n";
    const messages = linter.verify(input, getConfig(entries));
    const result = verifyAndFix(input, entries);

    assert.equal(messages.length, 1);
    assert.equal(result.output, "const first = 1;\n\nconst second = 2;\n");
    assert.deepEqual(result.messages, []);
});


test("does not duplicate nested class and global diagnostics", () => {
    const entries = [
        { between: "class-methods", exact: 1 },
        { between: "anything", max: 1 }
    ];
    const input = "class Example {\n    first() {}\n\n\n\n    second() {}\n}\n";
    const messages = linter.verify(input, getConfig(entries));
    const result = verifyAndFix(input, entries);

    assert.equal(messages.length, 1);
    assert.equal(result.output, "class Example {\n    first() {}\n\n    second() {}\n}\n");
    assert.deepEqual(result.messages, []);
});


test("reports overlapping specific and global excess only once", () => {
    const entries = [
        { around: "functions", exact: 1 },
        { between: "anything", max: 1 }
    ];
    const input = "function first() {}\n\n\n\nfunction second() {}\n";
    const messages = linter.verify(input, getConfig(entries));
    const result = verifyAndFix(input, entries);

    assert.equal(messages.length, 1);
    assert.equal(result.output, "function first() {}\n\nfunction second() {}\n");
    assert.deepEqual(result.messages, []);
});


test("preserves comments while applying specific spacing", () => {
    const entries = [{ around: "functions", exact: 2 }];
    const input = "function first() {}\n\n\n\n// Keep this comment\nfunction second() {}\n";
    const expected = "function first() {}\n\n\n// Keep this comment\nfunction second() {}\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, expected);
    assert.deepEqual(result.messages, []);
});


test("uses CRLF for inserted and removed lines", () => {
    const entries = [{ around: "functions", exact: 2 }];
    const missingLines = verifyAndFix("function first() {}\r\nfunction second() {}\r\n", entries);
    const excessLines = verifyAndFix(
        "function first() {}\r\n\r\n\r\n\r\nfunction second() {}\r\n",
        entries
    );

    assert.equal(missingLines.output, "function first() {}\r\n\r\n\r\nfunction second() {}\r\n");
    assert.equal(excessLines.output, "function first() {}\r\n\r\n\r\nfunction second() {}\r\n");
    assert.equal(/(^|[^\r])\n/.test(missingLines.output), false);
    assert.equal(/(^|[^\r])\n/.test(excessLines.output), false);
    assert.deepEqual(missingLines.messages, []);
    assert.deepEqual(excessLines.messages, []);
});


test("replaces same-line separators when inserting spacing", () => {
    const entries = [{ between: "top-level-variables", exact: 1 }];
    const input = "const first = 1;   const second = 2;\n";
    const result = verifyAndFix(input, entries);

    assert.equal(result.output, "const first = 1;\n\nconst second = 2;\n");
    assert.deepEqual(result.messages, []);
});


test("uses the local line ending for each spacing insertion", () => {
    const entries = [{ around: "functions", exact: 1 }];
    const input = "function first() {}\r\nfunction second() {} function third() {}\nfunction fourth() {}\r\n";
    const result = verifyAndFix(input, entries);

    assert.equal(
        result.output,
        "function first() {}\r\n\r\nfunction second() {}\n\nfunction third() {}\n\nfunction fourth() {}\r\n"
    );
    assert.deepEqual(result.messages, []);
});


test("reports configured severity and precise missing-spacing location", () => {
    const entries = [{ around: "functions", exact: 1 }];
    const nextLine = "function second() {";
    const messages = linter.verify(
        `function first() {}\n${nextLine}\n    return true;\n}\n`,
        getConfig(entries, "warn")
    );

    assert.equal(messages.length, 1);
    assert.equal(messages[0].severity, 1);
    assert.ok(messages[0].fix);
    assert.equal(messages[0].line, 2);
    assert.equal(messages[0].endLine, 2);
    assert.equal(messages[0].column, 1);
    assert.equal(messages[0].endColumn, nextLine.length + 1);
});


test("highlights the first excess blank line", () => {
    const entries = [{ around: "functions", exact: 2 }];
    const messages = linter.verify(
        "function first() {}\n\n\n\nfunction second() {}\n",
        getConfig(entries)
    );

    assert.equal(messages.length, 1);
    assert.equal(messages[0].line, 4);
    assert.equal(messages[0].endLine, 5);
    assert.equal(messages[0].column, 1);
    assert.equal(messages[0].endColumn, 1);
});


test("is idempotent with specific and global entries", () => {
    const entries = [
        { around: "functions", exact: 2 },
        { between: "anything", max: 2 }
    ];
    const input = "function first() {}\n\n\n\n\nfunction second() {}\n";
    const firstPass = verifyAndFix(input, entries);
    const secondPass = verifyAndFix(firstPass.output, entries);

    assert.equal(firstPass.output, "function first() {}\n\n\nfunction second() {}\n");
    assert.equal(firstPass.fixed, true);
    assert.equal(secondPass.fixed, false);
    assert.equal(secondPass.output, firstPass.output);
    assert.deepEqual(secondPass.messages, []);
});


test("accepts every supported keyword and form combination", () => {
    const validEntries = [
        { after: "imports", exact: 1 },
        { around: "exports", exact: 1 },
        { around: ["exports", "functions"], exact: 1 },
        { around: "functions", exact: 1 },
        { around: "classes", exact: 1 },
        { around: "blocks", exact: 1 },
        { before: "returns", exact: 1 },
        { before: "constructor", exact: 1 },
        { between: "imports", exact: 1 },
        { between: "exports", exact: 1 },
        { between: "test-calls", exact: 1 },
        { between: "class-methods", exact: 1 },
        { between: "class-fields", exact: 1 },
        { between: "top-level-variables", exact: 1 },
        { between: "anything", max: 1 }
    ];

    for (const entry of validEntries) {
        assert.doesNotThrow(() => linter.verify("const value = 1;", getConfig([entry])));
    }
});


test("rejects unsupported keyword and form combinations in the option schema", () => {
    const invalidEntries = [
        [{ before: "imports", exact: 1 }],
        [{ around: "returns", exact: 1 }],
        [{ around: "constructor", exact: 1 }],
        [{ between: "constructor", exact: 1 }],
        [{ before: "class-methods", exact: 1 }],
        [{ after: "class-methods", exact: 1 }],
        [{ between: "functions", exact: 1 }],
        [{ around: "anything", max: 1 }]
    ];

    for (const entries of invalidEntries) {
        assert.throws(
            () => linter.verify("const value = 1;", getConfig(entries)),
            /should be equal to one of the allowed values/
        );
    }
});


test("rejects unsupported spacing bounds for between anything", () => {
    assert.throws(
        () => linter.verify("const value = 1;", getConfig([{ between: "anything", exact: 1 }])),
        /supports only max for between: anything/
    );
});


test("rejects invalid ranges and contradictions with the global maximum", () => {
    const invalidEntries = [
        [{ around: "functions", min: 2, max: 1 }],
        [
            { around: "functions", exact: 2 },
            { between: "anything", max: 1 }
        ],
        [
            { between: "test-calls", min: 3 },
            { between: "anything", max: 2 }
        ]
    ];

    for (const entries of invalidEntries) {
        assert.throws(() => linter.verify("const value = 1;", getConfig(entries)));
    }
});