import blankLines, { presets } from "eslint-plugin-blank-lines";


export default [
    {
        ignores: ["**/*.md", "visualizer/dist/**"]
    },
    {
        files: ["**/*.js", "**/*.mjs", "**/*.cjs"],
        languageOptions: {
            ecmaVersion: "latest",
            sourceType: "module"
        },
        plugins: {
            "blank-lines": blankLines
        },
        rules: {
            "blank-lines/spacing": ["warn", presets.spacious]
        }
    }
];
