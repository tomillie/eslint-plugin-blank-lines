const BLANK_LINE_PATTERN = /^\s*$/;


/**
 * Collects every source line occupied by a token or comment.
 * @param {object} sourceCode ESLint source-code object.
 * @returns {Set<number>} Lines containing source content.
 */
function getContentLines(sourceCode) {
    const contentLines = new Set();

    for (const token of sourceCode.tokensAndComments ?? sourceCode.ast.tokens ?? []) {
        for (let line = token.loc.start.line; line <= token.loc.end.line; line++) {
            contentLines.add(line);
        }
    }

    return contentLines;
}


/**
 * Determines whether a source line is empty and contains no token or comment.
 * @param {object} sourceCode ESLint source-code object.
 * @param {number} line One-based source line number.
 * @param {Set<number>} contentLines Lines occupied by source content.
 * @returns {boolean} Whether the line is blank.
 */
function isBlankLine(sourceCode, line, contentLines) {
    return BLANK_LINE_PATTERN.test(sourceCode.lines[line - 1]) && !contentLines.has(line);
}


/**
 * Lists blank lines between two AST nodes.
 * @param {object} sourceCode ESLint source-code object.
 * @param {object} previousNode The preceding AST node.
 * @param {object} nextNode The following AST node.
 * @param {Set<number>} [contentLines] Lines occupied by source content.
 * @returns {number[]} One-based line numbers of blank lines in the gap.
 */
function getBlankLineNumbers(sourceCode, previousNode, nextNode, contentLines = getContentLines(sourceCode)) {
    const blankLineNumbers = [];

    for (let line = previousNode.loc.end.line + 1; line < nextNode.loc.start.line; line++) {
        if (isBlankLine(sourceCode, line, contentLines)) {
            blankLineNumbers.push(line);
        }
    }

    return blankLineNumbers;
}


/**
 * Chooses the source range to highlight for a spacing violation.
 * @param {object} sourceCode ESLint source-code object.
 * @param {object} previousNode The preceding AST node.
 * @param {object} nextNode The following AST node.
 * @param {number[]} blankLineNumbers Blank lines found between the nodes.
 * @param {number} expectedBlankLines Configured blank-line count.
 * @returns {object} ESLint source location.
 */
function getSpacingLocation(sourceCode, previousNode, nextNode, blankLineNumbers, expectedBlankLines) {
    const highlightedBlankLine = blankLineNumbers.length > expectedBlankLines
        ? blankLineNumbers[expectedBlankLines]
        : blankLineNumbers[0];

    if (highlightedBlankLine !== undefined) {
        return {
            start: { line: highlightedBlankLine, column: 0 },
            end: { line: highlightedBlankLine + 1, column: 0 }
        };
    }

    if (previousNode.loc.end.line === nextNode.loc.start.line) {
        return {
            start: previousNode.loc.end,
            end: nextNode.loc.start
        };
    }

    const nextLine = nextNode.loc.start.line;

    return {
        start: { line: nextLine, column: 0 },
        end: { line: nextLine, column: sourceCode.lines[nextLine - 1].length }
    };
}


/**
 * Gets the source offset at the beginning of a one-based line.
 * @param {object} sourceCode ESLint source-code object.
 * @param {number} line One-based source line number.
 * @returns {number} Zero-based source offset.
 */
function getLineStart(sourceCode, line) {
    return sourceCode.lineStartIndices?.[line - 1] ??
        sourceCode.getIndexFromLoc({ line, column: 0 });
}


/**
 * Gets the source offset at the end of a one-based line.
 * @param {object} sourceCode ESLint source-code object.
 * @param {number} line One-based source line number.
 * @returns {number} Zero-based source offset.
 */
function getLineEnd(sourceCode, line) {
    if (line < sourceCode.lines.length) {
        return getLineStart(sourceCode, line + 1);
    }

    return sourceCode.text.length;
}


/**
 * Gets the closest preceding line ending at or before a one-based line.
 * @param {object} sourceCode ESLint source-code object.
 * @param {number} line One-based source line number.
 * @returns {string} The local line ending, or LF when the source has none.
 */
function getLineEnding(sourceCode, line) {
    for (let currentLine = line; currentLine > 0; currentLine--) {
        const contentEnd = getLineStart(sourceCode, currentLine) +
            sourceCode.lines[currentLine - 1].length;
        const lineEnding = sourceCode.text.slice(contentEnd, getLineEnd(sourceCode, currentLine));

        if (lineEnding.length > 0) {
            return lineEnding;
        }
    }

    return "\n";
}


/**
 * Removes one blank line using an ESLint fixer.
 * @param {object} fixer ESLint fixer.
 * @param {object} sourceCode ESLint source-code object.
 * @param {number} line One-based line number to remove.
 * @returns {object} Fixer removal operation.
 */
export function removeBlankLine(fixer, sourceCode, line) {
    const start = getLineStart(sourceCode, line);
    const end = getLineEnd(sourceCode, line);
    const fix = fixer.removeRange([start, end]);

    if (start === end && line > 1) {
        return fixer.removeRange([getLineEnd(sourceCode, line - 1), end]);
    }

    return fix;
}


/**
 * Creates fixes that add or remove blank lines between two AST nodes.
 * @param {object} fixer ESLint fixer.
 * @param {object} sourceCode ESLint source-code object.
 * @param {object} previousNode The preceding AST node.
 * @param {object} nextNode The following AST node.
 * @param {number[]} blankLineNumbers Blank lines found between the nodes.
 * @param {number} expectedBlankLines Configured blank-line count.
 * @returns {object|object[]} Fixer operation or operations.
 */
function createFix(fixer, sourceCode, previousNode, nextNode, blankLineNumbers, expectedBlankLines) {
    if (blankLineNumbers.length < expectedBlankLines) {
        const missingLineCount = expectedBlankLines - blankLineNumbers.length;
        const lineEnding = getLineEnding(sourceCode, previousNode.loc.end.line);

        if (previousNode.loc.end.line < nextNode.loc.start.line) {
            const position = getLineStart(sourceCode, previousNode.loc.end.line + 1);

            return fixer.insertTextBeforeRange([position, position], lineEnding.repeat(missingLineCount));
        }

        const nextNodeStart = sourceCode.getIndexFromLoc(nextNode.loc.start);
        const separator = sourceCode.text.slice(
            sourceCode.getIndexFromLoc(previousNode.loc.end),
            nextNodeStart
        );
        const trailingWhitespace = separator.match(/[^\S\r\n\u2028\u2029]*$/u)?.[0] ?? "";

        return fixer.replaceTextRange(
            [nextNodeStart - trailingWhitespace.length, nextNodeStart],
            lineEnding.repeat(missingLineCount + 1)
        );
    }

    return blankLineNumbers.slice(expectedBlankLines).map((line) => removeBlankLine(fixer, sourceCode, line));
}


/**
 * Compares an actual blank-line count with configured spacing bounds.
 * @param {object} spacing Configured exact, minimum, or maximum spacing.
 * @param {number} actual Actual number of blank lines.
 * @returns {object|undefined} Violation details, if the count is outside bounds.
 */
function getSpacingViolation(spacing, actual) {
    if (spacing.exact !== undefined && actual !== spacing.exact) {
        return {
            expected: spacing.exact,
            messageId: "exactSpacing",
            target: spacing.exact
        };
    }

    if (spacing.min !== undefined && actual < spacing.min) {
        return {
            maximum: spacing.max,
            messageId: spacing.max === undefined ? "minimumSpacing" : "rangeSpacing",
            minimum: spacing.min,
            target: spacing.min
        };
    }

    if (spacing.max !== undefined && actual > spacing.max) {
        return {
            maximum: spacing.max,
            messageId: spacing.min === undefined ? "maximumSpacing" : "rangeSpacing",
            minimum: spacing.min,
            target: spacing.max
        };
    }

    return undefined;
}


/**
 * Reports a spacing violation and returns the blank lines found in the gap.
 * @param {object} context ESLint rule context.
 * @param {object} previousNode The preceding AST node.
 * @param {object} nextNode The following AST node.
 * @param {string} description Human-readable description of the checked gap.
 * @param {object} spacing Configured exact, minimum, or maximum spacing.
 * @param {Set<number>} contentLines Lines occupied by source content.
 * @returns {number[]} One-based line numbers of blank lines in the gap.
 */
export function checkSpacing(context, previousNode, nextNode, description, spacing, contentLines) {
    const { sourceCode } = context;
    const blankLineNumbers = getBlankLineNumbers(sourceCode, previousNode, nextNode, contentLines);
    const violation = getSpacingViolation(spacing, blankLineNumbers.length);

    if (violation === undefined) {
        return blankLineNumbers;
    }

    context.report({
        loc: getSpacingLocation(sourceCode, previousNode, nextNode, blankLineNumbers, violation.target),
        messageId: violation.messageId,
        data: {
            actual: blankLineNumbers.length,
            description,
            expected: violation.expected,
            maximum: violation.maximum,
            minimum: violation.minimum
        },
        fix: (fixer) => createFix(
            fixer,
            sourceCode,
            previousNode,
            nextNode,
            blankLineNumbers,
            violation.target
        )
    });

    return blankLineNumbers;
}


export { getContentLines, isBlankLine };
