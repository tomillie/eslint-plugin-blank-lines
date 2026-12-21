/**
 * Splits source text into display lines without retaining a trailing empty line.
 * @param {string} source Source text to split.
 * @returns {string[]} Source lines.
 */
function splitLines(source) {
    const lines = source.split(/\r\n|\r|\n/);

    if (lines.at(-1) === "") {
        lines.pop();
    }

    return lines;
}


/**
 * Adds configured range annotations to preview rows.
 * @param {object[]} rows Rows produced by the source diff.
 * @param {object[]} annotations Spacing constraints associated with source lines.
 * @returns {object[]} Rows with constraint badges and illustrative lines applied.
 */
export function annotatePreviewRows(rows, annotations) {
    const candidatesByLine = new Map();
    const targets = new Map();

    for (const [index, row] of rows.entries()) {
        const candidates = candidatesByLine.get(row.sourceLine) ?? [];
        candidates.push({ row, index });
        candidatesByLine.set(row.sourceLine, candidates);
    }

    for (const annotation of annotations) {
        if (annotation.exact !== undefined) {
            continue;
        }

        const candidates = candidatesByLine.get(annotation.line) ?? [];
        const target = candidates.find(({ row }) => row.blank) ??
            candidates.find(({ row }) => !row.blank && row.type === "line");

        if (target && !targets.has(target.index)) {
            targets.set(target.index, {
                ...annotation,
                min: annotation.min ?? 0
            });
        }
    }

    const annotatedRows = [];
    let illustrativeRows = 0;

    for (const [index, originalRow] of rows.entries()) {
        const annotation = targets.get(index);
        const row = {
            ...originalRow,
            outputLine: originalRow.outputLine === undefined
                ? undefined
                : originalRow.outputLine + illustrativeRows
        };

        if (!annotation) {
            annotatedRows.push(row);
            continue;
        }

        const constraint = { min: annotation.min, max: annotation.max };

        if (constraint.min === 0 && !row.blank) {
            annotatedRows.push({
                type: "added",
                text: "",
                blank: true,
                illustrative: true,
                sourceLine: row.sourceLine,
                outputLine: row.outputLine,
                constraint,
                showConstraint: true
            });
            illustrativeRows += 1;
            annotatedRows.push({ ...row, outputLine: row.outputLine + 1 });
            continue;
        }

        annotatedRows.push({ ...row, constraint, showConstraint: true });
    }

    return annotatedRows;
}


/**
 * Builds a line-based diff between source and autofixed output.
 * @param {string} source Original source text.
 * @param {string} output Autofixed source text.
 * @returns {{rows: object[], added: number, removed: number}} Diff rows and blank-line totals.
 */
export function createPreviewDiff(source, output) {
    const sourceLines = splitLines(source);
    const outputLines = splitLines(output);
    const rows = [];
    const lengths = Array.from({ length: sourceLines.length + 1 }, () =>
        new Uint32Array(outputLines.length + 1)
    );

    for (let sourceIndex = sourceLines.length - 1; sourceIndex >= 0; sourceIndex -= 1) {
        for (let outputIndex = outputLines.length - 1; outputIndex >= 0; outputIndex -= 1) {
            lengths[sourceIndex][outputIndex] = sourceLines[sourceIndex] === outputLines[outputIndex]
                ? lengths[sourceIndex + 1][outputIndex + 1] + 1
                : Math.max(lengths[sourceIndex + 1][outputIndex], lengths[sourceIndex][outputIndex + 1]);
        }
    }

    let sourceIndex = 0;
    let outputIndex = 0;
    let added = 0;
    let removed = 0;

    while (sourceIndex < sourceLines.length || outputIndex < outputLines.length) {
        if (sourceIndex < sourceLines.length &&
            outputIndex < outputLines.length &&
            sourceLines[sourceIndex] === outputLines[outputIndex]) {
            const text = outputLines[outputIndex];
            rows.push({
                type: "line",
                text,
                blank: text.trim() === "",
                sourceLine: sourceIndex + 1,
                outputLine: outputIndex + 1
            });
            sourceIndex += 1;
            outputIndex += 1;
        } else if (outputIndex < outputLines.length &&
            (sourceIndex === sourceLines.length ||
                lengths[sourceIndex][outputIndex + 1] > lengths[sourceIndex + 1][outputIndex])) {
            const text = outputLines[outputIndex];
            rows.push({
                type: "added",
                text,
                blank: text.trim() === "",
                sourceLine: Math.min(sourceIndex + 1, sourceLines.length),
                outputLine: outputIndex + 1
            });
            added += text.trim() === "" ? 1 : 0;
            outputIndex += 1;
        } else {
            const text = sourceLines[sourceIndex];
            rows.push({
                type: "removed",
                text,
                blank: text.trim() === "",
                sourceLine: sourceIndex + 1
            });
            removed += text.trim() === "" ? 1 : 0;
            sourceIndex += 1;
        }
    }

    return { rows, added, removed };
}


/**
 * Creates a short human-readable summary of blank-line changes.
 * @param {{added: number, removed: number}} diff Diff summary counts.
 * @returns {string} Summary suitable for the preview UI.
 */
export function summarizeDiff(diff) {
    const parts = [];

    if (diff.added > 0) {
        parts.push(`${diff.added} blank ${diff.added === 1 ? "line" : "lines"} added`);
    }

    if (diff.removed > 0) {
        parts.push(`${diff.removed} blank ${diff.removed === 1 ? "line" : "lines"} removed`);
    }

    return parts.length > 0 ? parts.join(" · ") : "No whitespace changes";
}
