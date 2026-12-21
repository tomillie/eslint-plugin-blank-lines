import type { ESLint } from "eslint";

type Bounds =
    | { exact: number; min?: never; max?: never }
    | { exact?: never; min: number; max?: number }
    | { exact?: never; min?: never; max: number };

type AroundKeyword = "exports" | "functions" | "classes" | "blocks";
type BetweenKeyword =
    | "imports"
    | "exports"
    | "test-calls"
    | "class-methods"
    | "class-fields"
    | "top-level-variables"
    | "anything";

export type SpacingEntry = Bounds & (
    | { after: "imports"; around?: never; before?: never; between?: never }
    | { around: AroundKeyword | AroundKeyword[]; after?: never; before?: never; between?: never }
    | { before: "returns" | "constructor"; after?: never; around?: never; between?: never }
    | { between: BetweenKeyword; after?: never; around?: never; before?: never }
);

export const presets: {
    spacious: SpacingEntry[];
    conventional: SpacingEntry[];
    flexible: SpacingEntry[];
    minimal: SpacingEntry[];
};

declare const plugin: ESLint.Plugin;

export default plugin;
