import packageJson from "./package.json" with { type: "json" };
import spacing from "./rules/spacing.js";


const presets = {
    spacious: [
        { after: "imports", exact: 2 },
        { between: "test-calls", min: 1, max: 2 },
        { before: "returns", exact: 1 },
        { around: ["functions", "classes", "exports"], exact: 2 },
        { around: "blocks", exact: 1 },
        { between: "top-level-variables", max: 1 },
        { between: "class-methods", exact: 2 }
    ],
    conventional: [
        { after: "imports", exact: 1 },
        { before: "returns", exact: 1 },
        { around: ["functions", "classes", "exports", "blocks"], exact: 1 },
        { between: "test-calls", exact: 1 },
        { between: "class-methods", exact: 1 },
        { between: "anything", max: 1 }
    ],
    flexible: [
        { after: "imports", min: 1, max: 2 },
        { before: "returns", min: 1, max: 2 },
        { around: ["functions", "classes", "exports", "blocks"], min: 1, max: 2 },
        { between: "test-calls", min: 1, max: 2 },
        { between: "class-methods", min: 1, max: 2 },
        { between: "class-fields", max: 1 },
        { between: "top-level-variables", max: 1 },
        { between: "anything", max: 2 }
    ],
    minimal: [
        { after: "imports", exact: 1 },
        { before: "returns", exact: 1 },
        { between: "class-methods", exact: 1 },
        { between: "anything", max: 1 }
    ]
};

const plugin = {
    meta: {
        name: "eslint-plugin-blank-lines",
        version: packageJson.version
    },
    rules: {
        spacing
    },
    configs: {}
};

for (const [name, spacing] of Object.entries(presets)) {
    plugin.configs[name] = {
        name: `blank-lines/${name}`,
        plugins: {
            "blank-lines": plugin
        },
        rules: {
            "blank-lines/spacing": ["warn", spacing]
        }
    };
}

const conflictingRules = {
    "lines-around-comment": ["@stylistic", "@typescript-eslint"],
    "lines-around-directive": [],
    "lines-between-class-members": ["@stylistic", "@typescript-eslint"],
    "newline-after-var": [],
    "newline-before-return": [],
    "no-multiple-empty-lines": ["@stylistic"],
    "padded-blocks": ["@stylistic"],
    "padding-line-between-statements": ["@stylistic"]
};
const exclusiveRules = {};

for (const [name, namespaces] of Object.entries(conflictingRules)) {
    const ruleIds = [
        name,
        `@/${name}`,
        ...namespaces.map((namespace) => `${namespace}/${name}`)
    ];

    for (const ruleId of ruleIds) {
        exclusiveRules[ruleId] = "off";
    }
}

plugin.configs.exclusive = {
    name: "blank-lines/exclusive",
    rules: exclusiveRules
};


export { presets };


export default plugin;
