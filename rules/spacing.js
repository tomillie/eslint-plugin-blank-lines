import {
    createRuleState,
    registerBlockStatement,
    registerClassBody,
    registerNestedStatements,
    registerProgram,
    runChecks
} from "./spacing-checks.js";
import { entrySchema } from "./spacing-config.js";


export default {
    meta: {
        type: "layout",
        docs: {
            description: "Enforce configured blank-line counts before, around, and between code constructs"
        },
        fixable: "whitespace",
        schema: [
            {
                type: "array",
                items: entrySchema
            },
            {
                type: "object",
                properties: {
                    testCallNames: {
                        type: "array",
                        uniqueItems: true,
                        items: {
                            type: "string",
                            minLength: 1
                        }
                    }
                },
                additionalProperties: false
            }
        ],
        messages: {
            exactSpacing: "Expected exactly {{ expected }} blank line(s) {{ description }}; found {{ actual }}.",
            minimumSpacing: "Expected at least {{ minimum }} blank line(s) {{ description }}; found {{ actual }}.",
            maximumSpacing: "Expected at most {{ maximum }} blank line(s) {{ description }}; found {{ actual }}.",
            rangeSpacing: "Expected between {{ minimum }} and {{ maximum }} blank lines {{ description }}; found {{ actual }}."
        }
    },
    /**
     * Creates visitors that collect statements and report spacing violations.
     * @param {object} context ESLint rule context.
     * @returns {object} ESLint AST listeners.
     */
    create(context) {
        const state = createRuleState(context);

        return {
            /**
             * Records the program body and the end of its import section.
             * @param {object} node Program AST node.
             * @returns {void}
             */
            Program(node) {
                registerProgram(state, node);
            },
            /**
             * Registers block statements with test-callback or nested-block rules.
             * @param {object} node Block statement AST node.
             * @returns {void}
             */
            BlockStatement(node) {
                registerBlockStatement(state, node);
            },
            /**
             * Registers static-block statements for nested spacing checks.
             * @param {object} node Static-block AST node.
             * @returns {void}
             */
            StaticBlock(node) {
                registerNestedStatements(state, node, node.body);
            },
            /**
             * Registers switch-case consequents for nested spacing checks.
             * @param {object} node Switch-case AST node.
             * @returns {void}
             */
            SwitchCase(node) {
                registerNestedStatements(state, node, node.consequent);
            },
            /**
             * Registers class members for constructor and member spacing checks.
             * @param {object} node Class-body AST node.
             * @returns {void}
             */
            ClassBody(node) {
                registerClassBody(state, node);
            },
            /**
             * Runs deferred spacing checks after all program visitors have completed.
             * @returns {void}
             */
            "Program:exit"() {
                runChecks(state);
            }
        };
    }
};
