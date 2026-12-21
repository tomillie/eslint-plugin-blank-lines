const FUNCTION_TYPES = new Set([
    "FunctionDeclaration",
    "FunctionExpression",
    "ArrowFunctionExpression",
    "TSDeclareFunction"
]);
const CLASS_TYPES = new Set(["ClassDeclaration", "ClassExpression"]);
const EXPORT_TYPES = new Set([
    "ExportNamedDeclaration",
    "ExportDefaultDeclaration",
    "ExportAllDeclaration"
]);
const METHOD_TYPES = new Set([
    "MethodDefinition",
    "ClassMethod",
    "ClassPrivateMethod",
    "TSDeclareMethod",
    "TSAbstractMethodDefinition"
]);
const FIELD_TYPES = new Set([
    "PropertyDefinition",
    "ClassProperty",
    "ClassPrivateProperty",
    "TSAbstractPropertyDefinition",
    "AccessorProperty"
]);
const BLOCK_TYPES = new Set([
    "IfStatement",
    "SwitchStatement",
    "ForStatement",
    "ForInStatement",
    "ForOfStatement",
    "WhileStatement",
    "DoWhileStatement",
    "TryStatement"
]);


/**
 * Checks whether a statement is a function declaration or function-valued variable.
 * @param {object} statement AST statement to inspect.
 * @returns {boolean} Whether the statement defines a function.
 */
function isFunction(statement) {
    if (EXPORT_TYPES.has(statement.type)) {
        return false;
    }

    if (FUNCTION_TYPES.has(statement.type)) {
        return true;
    }

    return statement.type === "VariableDeclaration" && statement.declarations.some(({ init }) =>
        init && ["FunctionExpression", "ArrowFunctionExpression"].includes(init.type)
    );
}


/**
 * Checks whether a statement is a class declaration or class-valued variable.
 * @param {object} statement AST statement to inspect.
 * @returns {boolean} Whether the statement defines a class.
 */
function isClass(statement) {
    if (EXPORT_TYPES.has(statement.type)) {
        return false;
    }

    if (CLASS_TYPES.has(statement.type)) {
        return true;
    }

    return statement.type === "VariableDeclaration" && statement.declarations.some(({ init }) =>
        init && init.type === "ClassExpression"
    );
}


/**
 * Checks whether a statement is an export declaration.
 * @param {object} statement AST statement to inspect.
 * @returns {boolean} Whether the statement is an export.
 */
function isExport(statement) {
    return EXPORT_TYPES.has(statement.type);
}


/**
 * Checks whether a statement is a non-export variable declaration.
 * @param {object} statement AST statement to inspect.
 * @returns {boolean} Whether the statement is a variable declaration.
 */
function isVariable(statement) {
    return !isExport(statement) && statement.type === "VariableDeclaration";
}


/**
 * Checks whether an AST method node is a constructor.
 * @param {object} node AST node to inspect.
 * @returns {boolean} Whether the node is a constructor method.
 */
function isConstructor(node) {
    return METHOD_TYPES.has(node.type) && node.kind === "constructor";
}


/**
 * Resolves the root identifier used by a test-call expression.
 * @param {object} node AST expression to inspect.
 * @returns {string|undefined} Root identifier name, if present.
 */
function getTestCallName(node) {
    if (node.type === "Identifier") {
        return node.name;
    }

    if (node.type === "MemberExpression") {
        return getTestCallName(node.object);
    }

    if (node.type === "CallExpression") {
        return getTestCallName(node.callee);
    }

    if (node.type === "ChainExpression") {
        return getTestCallName(node.expression);
    }

    return undefined;
}


/**
 * Checks whether an AST node is a call to a configured test function.
 * @param {object} node AST expression to inspect.
 * @param {string[]} testCallNames Configured test-call names.
 * @returns {boolean} Whether the expression is a configured test call.
 */
export function isTestCallExpression(node, testCallNames) {
    return node.type === "CallExpression" && testCallNames.includes(getTestCallName(node.callee));
}


/**
 * Checks whether a statement wraps a configured test-call expression.
 * @param {object} statement AST statement to inspect.
 * @param {string[]} testCallNames Configured test-call names.
 * @returns {boolean} Whether the statement is a configured test call.
 */
function isTestCallStatement(statement, testCallNames) {
    return statement.type === "ExpressionStatement" &&
        isTestCallExpression(statement.expression, testCallNames);
}


/**
 * Matches an AST node against one supported spacing keyword.
 * @param {object} node AST node to inspect.
 * @param {string} keyword Spacing keyword.
 * @param {string[]} testCallNames Configured test-call names.
 * @returns {boolean} Whether the node matches the keyword.
 */
export function matchesKeyword(node, keyword, testCallNames) {
    switch (keyword) {
        case "imports":
            return node.type === "ImportDeclaration";
        case "exports":
            return isExport(node);
        case "functions":
            return isFunction(node);
        case "classes":
            return isClass(node);
        case "blocks":
            return BLOCK_TYPES.has(node.type);
        case "test-calls":
            return isTestCallStatement(node, testCallNames);
        case "constructor":
            return isConstructor(node);
        case "class-methods":
            return METHOD_TYPES.has(node.type) && !isConstructor(node);
        case "class-fields":
            return FIELD_TYPES.has(node.type);
        case "top-level-variables":
            return isVariable(node);
        default:
            return false;
    }
}


/**
 * Checks whether a keyword is enabled in the current statement-list scope.
 * @param {string} keyword Spacing keyword.
 * @param {Set<string>|null} allowedKeywords Keywords allowed in this scope.
 * @returns {boolean} Whether the keyword is permitted.
 */
export function isKeywordAllowed(keyword, allowedKeywords) {
    return allowedKeywords === null || allowedKeywords.has(keyword);
}


/**
 * Matches a node against a keyword only when that keyword is allowed in scope.
 * @param {object} node AST node to inspect.
 * @param {string} keyword Spacing keyword.
 * @param {string[]} testCallNames Configured test-call names.
 * @param {Set<string>|null} allowedKeywords Keywords allowed in this scope.
 * @returns {boolean} Whether the scoped node matches the keyword.
 */
function matchesScopedKeyword(node, keyword, testCallNames, allowedKeywords) {
    return isKeywordAllowed(keyword, allowedKeywords) && matchesKeyword(node, keyword, testCallNames);
}


/**
 * Checks whether a node matches any keyword permitted in the current scope.
 * @param {object} node AST node to inspect.
 * @param {string[]} keywords Spacing keywords to test.
 * @param {string[]} testCallNames Configured test-call names.
 * @param {Set<string>|null} [allowedKeywords] Keywords allowed in this scope.
 * @returns {boolean} Whether any keyword matches.
 */
export function matchesAnyKeyword(node, keywords, testCallNames, allowedKeywords = null) {
    return keywords.some((keyword) => matchesScopedKeyword(node, keyword, testCallNames, allowedKeywords));
}
