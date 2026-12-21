import {
    KEYWORDS,
    presets,
    createAllSupportedState,
    createEntry,
    createInitialState,
    createPresetState,
    generateFlatConfig,
    getEntryKeywords,
    validateState
} from "./config.js";
import { createPreviewEngine } from "./engine.js";
import { highlightJavaScript } from "./highlight.js";
import { annotatePreviewRows, createPreviewDiff, summarizeDiff } from "./preview.js";
import { SAMPLES } from "./sample.js";


const elements = {
    entries: document.querySelector("#entries"),
    form: document.querySelector("#controls-form"),
    settingsForm: document.querySelector("#settings-form"),
    add: document.querySelector("#add-button"),
    preset: document.querySelector("#preset-picker"),
    entryCount: document.querySelector("#entry-count"),
    diagnostics: document.querySelector("#diagnostics"),
    reset: document.querySelector("#reset-button"),
    expandAll: document.querySelector("#expand-all-button"),
    collapseAll: document.querySelector("#collapse-all-button"),
    showDashes: document.querySelector("#show-dashes"),
    severity: document.querySelector("#severity"),
    namesEnabled: document.querySelector("#test-names-enabled"),
    names: document.querySelector("#test-call-names"),
    namesHint: document.querySelector("#test-names-hint"),
    namesError: document.querySelector("#test-names-error"),
    preview: document.querySelector("#code-preview"),
    previewPanel: document.querySelector("#code-preview-panel"),
    previewError: document.querySelector("#preview-error"),
    previewSummary: document.querySelector("#preview-summary"),
    config: document.querySelector("#config-output"),
    copyConfig: document.querySelector("#copy-config-button"),
    copyLabel: document.querySelector("#copy-config-label"),
    copyStatus: document.querySelector("#copy-status"),
    tabs: [...document.querySelectorAll("[data-sample]")]
};

const queryPreset = new URLSearchParams(window.location.search).get("preset");
let state = queryPreset && Object.hasOwn(presets, queryPreset)
    ? createPresetState(queryPreset)
    : createInitialState();
let view = "formatted";
let showDashes = true;
let sampleIndex = 0;
let engine;
let engineError;
let animationTimer;
let copyTimer;
let lastCopyAnnouncement = "";
let renderedSignature = "";

const icons = {
    up: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 12 5-5 5 5"/></svg>',
    down: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 8 5 5 5-5"/></svg>',
    remove: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5 5 15"/></svg>',
    chevron: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m6 8 4 4 4-4"/></svg>'
};


/**
 * Escapes text before inserting it into generated HTML.
 * @param {*} value Value to escape.
 * @returns {string} HTML-safe text.
 */
function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}


/**
 * Capitalizes the first character of a lowercased label.
 * @param {string} value Text to format.
 * @returns {string} Sentence-cased text.
 */
function sentenceCase(value) {
    const lowerCase = value.toLowerCase();

    return lowerCase.charAt(0).toUpperCase() + lowerCase.slice(1);
}


/**
 * Builds the human-readable name shown for a spacing entry.
 * @param {object} entry Spacing entry to describe.
 * @returns {string} Entry label.
 */
function getEntryName(entry) {
    const keywords = getEntryKeywords(entry).filter(Boolean);
    const names = keywords.map((keyword) => (KEYWORDS[keyword]?.label ?? keyword).toLowerCase());

    return `${sentenceCase(entry.form)} ${names.join(" + ") || "construct"}`;
}


/**
 * Renders the supported construct checkboxes for a spacing entry.
 * @param {object} entry Spacing entry to render.
 * @returns {string} Checkbox markup.
 */
function renderKeywordControl(entry) {
    const supported = Object.keys(KEYWORDS).filter((keyword) => KEYWORDS[keyword].forms.includes(entry.form));
    const multiple = entry.form === "around";
    const hintId = `${entry.id}-construct-hint`;

    return `${!multiple ? `<span class="field-hint" id="${hintId}">Choose one construct; this position accepts a single keyword.</span>` : ""}
    <div class="keyword-checkboxes" ${!multiple ? `aria-describedby="${hintId}"` : ""}>${supported.map((keyword) => `
        <label for="${entry.id}-keyword-${keyword}"><input id="${entry.id}-keyword-${keyword}" type="checkbox" data-field="keyword" value="${keyword}" ${entry.keywords.includes(keyword) ? "checked" : ""}><span>${KEYWORDS[keyword].label}</span></label>
    `).join("")}</div>`;
}


/**
 * Renders count-mode and numeric-bound controls for a spacing entry.
 * @param {object} entry Spacing entry to render.
 * @returns {string} Count-control markup.
 */
function renderCountControls(entry) {
    const anything = getEntryKeywords(entry).includes("anything");
    const modes = anything ? [["max", "At most"]] : [["exact", "Exactly"], ["min", "At least"], ["max", "At most"], ["range", "Range"]];

    return `<div class="field">
        <label for="${entry.id}-count-mode">Blank lines</label>
        <select id="${entry.id}-count-mode" data-field="countMode">${modes.map(([value, label]) => `<option value="${value}" ${entry.countMode === value ? "selected" : ""}>${label}</option>`).join("")}</select>
    </div>
    ${entry.countMode === "exact" ? `<div class="field"><label for="${entry.id}-exact">Count</label><input id="${entry.id}-exact" data-field="exact" type="number" min="0" step="1" value="${entry.exact}"></div>` : ""}
    ${entry.countMode === "min" ? `<div class="field"><label for="${entry.id}-min">Minimum</label><input id="${entry.id}-min" data-field="min" type="number" min="0" step="1" value="${entry.min}"></div>` : ""}
    ${entry.countMode === "max" ? `<div class="field"><label for="${entry.id}-max">Maximum</label><input id="${entry.id}-max" data-field="max" type="number" min="0" step="1" value="${entry.max}"></div>` : ""}
    ${entry.countMode === "range" ? `<div class="field"><label for="${entry.id}-min">Minimum</label><input id="${entry.id}-min" data-field="min" type="number" min="0" step="1" value="${entry.min}"></div><div class="field"><label for="${entry.id}-max">Maximum</label><input id="${entry.id}-max" data-field="max" type="number" min="0" step="1" value="${entry.max}"></div>` : ""}`;
}


/**
 * Renders all spacing entries and updates the entry-list controls.
 * @param {object} validation Current configuration validation result.
 * @returns {void}
 */
function renderEntries(validation) {
    const enabledCount = state.entries.filter((entry) => entry.enabled).length;
    const allExpanded = state.entries.length > 0 && state.entries.every((entry) => entry.expanded);
    const allCollapsed = state.entries.length > 0 && state.entries.every((entry) => !entry.expanded);
    elements.expandAll.disabled = state.entries.length === 0 || allExpanded;
    elements.collapseAll.disabled = state.entries.length === 0 || allCollapsed;
    elements.entryCount.textContent = state.entries.length === 0
        ? "No spacing rules yet"
        : `${enabledCount} set · ${state.entries.length - enabledCount} unset`;
    elements.preset.value = state.preset && (state.preset === "all" || state.entries.length > 0) ? state.preset : "";

    if (state.entries.length === 0) {
        elements.entries.innerHTML = '<p class="entries-empty">No rules configured. Choose a preset or add a spacing rule to start.</p>';

        return;
    }

    elements.entries.innerHTML = state.entries.map((entry, index) => {
        const error = validation.errors[index];
        const errorId = `${entry.id}-error`;
        const bodyId = `${entry.id}-body`;

        return `<fieldset class="entry" data-id="${entry.id}" ${entry.enabled ? "" : "data-unset"} ${entry.expanded ? "data-expanded" : ""}>
            <legend class="visually-hidden">Spacing rule ${index + 1}</legend>
            <div class="entry-header">
                <button class="entry-expand" id="${entry.id}-expand" type="button" data-action="toggle" aria-expanded="${entry.expanded}" aria-controls="${bodyId}" aria-label="${entry.expanded ? "Collapse" : "Expand"} rule ${index + 1}">${icons.chevron}</button>
                <span class="entry-number">${String(index + 1).padStart(2, "0")}</span>
                <button class="entry-name" type="button" data-action="toggle" aria-expanded="${entry.expanded}" aria-controls="${bodyId}">${escapeHtml(getEntryName(entry))}</button>
                <span class="entry-state">${entry.enabled ? "Set" : "Unset"}</span>
                <label class="visually-hidden" for="${entry.id}-enabled">Rule ${index + 1} enabled</label>
                <input class="entry-toggle" id="${entry.id}-enabled" data-field="enabled" type="checkbox" role="switch" ${entry.enabled ? "checked" : ""} aria-describedby="${errorId}">
                <div class="entry-actions">
                    <button class="entry-action" type="button" data-action="move-up" aria-label="Move rule ${index + 1} up" ${index === 0 ? "disabled" : ""}>${icons.up}</button>
                    <button class="entry-action" type="button" data-action="move-down" aria-label="Move rule ${index + 1} down" ${index === state.entries.length - 1 ? "disabled" : ""}>${icons.down}</button>
                    <button class="entry-action" type="button" data-action="remove" aria-label="Remove rule ${index + 1}">${icons.remove}</button>
                </div>
            </div>
            <div class="entry-body" id="${bodyId}" ${entry.expanded ? "" : "hidden"}>
                <div class="field">
                    <label for="${entry.id}-form">Position</label>
                    <select id="${entry.id}-form" data-field="form">
                        ${["after", "around", "before", "between"].map((form) => `<option value="${form}" ${entry.form === form ? "selected" : ""}>${sentenceCase(form)}</option>`).join("")}
                    </select>
                </div>
                <div class="field field-wide">
                    <span class="field-label" id="${entry.id}-construct-label">Constructs</span>
                    <div role="group" aria-labelledby="${entry.id}-construct-label">${renderKeywordControl(entry)}</div>
                </div>
                ${renderCountControls(entry)}
                <p class="entry-error" id="${errorId}">${escapeHtml(error)}</p>
            </div>
        </fieldset>`;
    }).join("");
}


/**
 * Formats a spacing constraint for the preview badge and accessible label.
 * @param {{min: number, max: number|undefined}} constraint Effective count bounds.
 * @returns {{text: string, label: string}} Visible badge and accessible description.
 */
function formatConstraint(constraint) {
    if (constraint.max === undefined) {
        return { text: `≥ ${constraint.min} allowed`, label: `At least ${constraint.min} blank lines allowed here` };
    }

    if (constraint.min === 0) {
        return { text: `0–${constraint.max} allowed`, label: `0 to ${constraint.max} blank lines allowed here` };
    }

    return {
        text: `${constraint.min}–${constraint.max} allowed`,
        label: `${constraint.min} to ${constraint.max} blank lines allowed here`
    };
}


/**
 * Renders preview rows as syntax-highlighted code and spacing annotations.
 * @param {object[]} rows Rows to render.
 * @returns {void}
 */
function renderCodeRows(rows) {
    const fragment = document.createDocumentFragment();

    for (const row of rows) {
        const line = document.createElement("span");
        line.className = `code-line${row.blank ? " blank-line" : ""}${row.type === "added" ? " added" : row.type === "removed" ? " removed" : ""}${row.illustrative ? " illustrative-line" : ""}${showDashes ? "" : " dashes-hidden"}`;

        const number = document.createElement("span");
        number.className = "line-number";
        number.setAttribute("aria-hidden", "true");
        number.textContent = row.type === "removed" ? `−${row.sourceLine}` : String(row.outputLine);

        if (row.illustrative) {
            number.title = "Illustrative blank line for a range that allows zero; not inserted by ESLint autofix";
        }

        const sourceLine = document.createElement("span");
        sourceLine.className = "line-source";
        sourceLine.innerHTML = row.text ? highlightJavaScript(row.text) : "";
        line.append(number, sourceLine);

        if (row.showConstraint && showDashes) {
            const { text, label } = formatConstraint(row.constraint);
            const badge = document.createElement("span");
            badge.className = "range-badge code-range-badge";
            badge.textContent = text;
            badge.title = label;
            badge.setAttribute("aria-label", label);
            sourceLine.append(badge);

            if (row.illustrative) {
                const description = document.createElement("span");
                description.className = "visually-hidden";
                description.textContent = ` Illustrative blank line; ${label}; not inserted by ESLint autofix.`;
                sourceLine.append(description);
            }
        }

        if (showDashes && row.blank && (row.type !== "line" || row.illustrative)) {
            const marker = document.createElement("span");
            marker.className = "blank-line-marker";
            marker.setAttribute("aria-hidden", "true");
            line.append(marker);
        }

        line.append(document.createTextNode("\n"));
        fragment.append(line);
    }

    elements.preview.replaceChildren(fragment);
}


/**
 * Returns the currently selected sample file.
 * @returns {object} Selected sample metadata and source.
 */
function getSample() {
    return SAMPLES[sampleIndex];
}


/**
 * Displays the selected sample without applying spacing fixes.
 * @returns {void}
 */
function renderOriginal() {
    const sample = getSample();
    renderCodeRows(createPreviewDiff(sample.source, sample.source).rows);
    renderedSignature = `original:${sampleIndex}:${showDashes}`;
    elements.previewSummary.textContent = "Unformatted source";
    elements.diagnostics.hidden = true;
    elements.diagnostics.replaceChildren();
}


/**
 * Clears preview output and displays a status message.
 * @param {string} message Message to show in the preview summary.
 * @returns {void}
 */
function clearPreview(message) {
    elements.preview.replaceChildren();
    elements.diagnostics.replaceChildren();
    elements.diagnostics.hidden = true;
    elements.previewSummary.textContent = message;
    renderedSignature = "";
}


/**
 * Validates the current state and renders either the original or formatted preview.
 * @returns {void}
 */
function renderPreview() {
    const validation = validateState(state);
    const config = generateFlatConfig(state);

    elements.config.textContent = config ?? "Fix the highlighted settings to generate a valid flat config.";
    elements.copyConfig.disabled = !config;
    elements.names.readOnly = !state.testCallNamesEnabled;
    elements.names.setAttribute("aria-disabled", String(!state.testCallNamesEnabled));
    elements.namesHint.hidden = !state.testCallNamesEnabled;
    elements.namesHint.textContent = state.testCallNamesEnabled ? "Comma-separated" : "";
    elements.namesError.textContent = validation.namesError;
    elements.names.setAttribute("aria-invalid", String(Boolean(validation.namesError)));

    if (!validation.valid) {
        if (view === "original") {
            elements.previewError.hidden = true;
            renderOriginal();

            return;
        }

        const errors = [...validation.errors.filter(Boolean), validation.namesError].filter(Boolean);
        elements.previewError.hidden = false;
        elements.previewError.textContent = errors.join(" ");
        clearPreview("Configuration needs attention");

        return;
    }

    if (view === "original") {
        elements.previewError.hidden = true;
        elements.previewError.textContent = "";
        renderOriginal();

        return;
    }

    elements.previewError.hidden = true;

    if (!engine) {
        clearPreview(engineError ? "Engine unavailable" : "Loading ESLint…");

        if (engineError) {
            elements.previewError.hidden = false;
            elements.previewError.textContent = engineError;
        }

        return;
    }

    try {
        const sample = getSample();
        const result = engine.analyze(sample.source, state);
        const fatal = result.diagnostics.find((message) => message.fatal);

        if (fatal) {
            throw new Error(`${sample.name}: ${fatal.message}`);
        }

        const diff = createPreviewDiff(sample.source, result.output);
        const rows = annotatePreviewRows(diff.rows, result.annotations);
        const signature = `formatted:${sampleIndex}:${showDashes}:${JSON.stringify(state)}:${result.output}`;

        if (signature !== renderedSignature) {
            renderCodeRows(rows);
            renderedSignature = signature;
        }

        elements.previewSummary.textContent = summarizeDiff(diff);
        elements.diagnostics.hidden = result.messages.length === 0;

        if (result.messages.length > 0) {
            const list = document.createElement("ul");

            for (const message of result.messages) {
                const item = document.createElement("li");
                item.textContent = `Line ${message.line}: ${message.message}`;
                list.append(item);
            }

            elements.diagnostics.replaceChildren(list);
        } else {
            elements.diagnostics.replaceChildren();
        }
    } catch (error) {
        elements.previewError.hidden = false;
        elements.previewError.textContent = `Preview could not run: ${error.message}`;
        clearPreview("Preview unavailable");
    }
}


/**
 * Updates the controls and preview, optionally rebuilding entry markup.
 * @param {object} [options] Render options.
 * @param {boolean} [options.rebuild=false] Whether to rebuild the entry controls.
 * @returns {void}
 */
function render({ rebuild = false } = {}) {
    const validation = validateState(state);
    const activeElement = document.activeElement;
    const focusId = activeElement?.id;
    const focusSelection = activeElement?.matches?.('input[type="number"]')
        ? [activeElement.selectionStart, activeElement.selectionEnd]
        : undefined;

    if (rebuild) {
        renderEntries(validation);
        renderedSignature = "";
    } else {
        for (const [index, entry] of state.entries.entries()) {
            const element = elements.entries.querySelector(`[data-id="${entry.id}"]`);
            const error = element?.querySelector(".entry-error");

            if (error) {
                error.textContent = validation.errors[index];
            }
        }
    }

    elements.severity.value = state.severity;
    elements.namesEnabled.checked = state.testCallNamesEnabled;

    if (elements.names.value !== state.testCallNames) {
        elements.names.value = state.testCallNames;
    }

    if (rebuild && focusId) {
        const replacement = document.getElementById(focusId);
        replacement?.focus({ preventScroll: true });

        if (focusSelection && replacement?.setSelectionRange) {
            replacement.setSelectionRange(...focusSelection);
        }
    }

    renderPreview();
}


/**
 * Clears the selected preset after a user customization.
 * @returns {void}
 */
function markCustomized() {
    state.preset = "";
}


/**
 * Updates one entry and refreshes the visualizer.
 * @param {string} id Entry id to update.
 * @param {Function} callback Mutation applied to the selected entry.
 * @param {boolean} [rebuild=true] Whether to rebuild entry controls.
 * @param {boolean} [customized=true] Whether to clear the selected preset.
 * @returns {void}
 */
function updateEntry(id, callback, rebuild = true, customized = true) {
    const index = state.entries.findIndex((entry) => entry.id === id);

    if (index < 0) {
        return;
    }

    callback(state.entries[index], index);

    if (customized) {
        markCustomized();
    }

    render({ rebuild });
}


elements.entries.addEventListener("input", (event) => {
    const input = event.target.closest('input[type="number"][data-field]');
    const entryElement = event.target.closest(".entry");

    if (!input || !entryElement) {
        return;
    }

    updateEntry(entryElement.dataset.id, (entry) => {
        entry[input.dataset.field] = input.value === "" ? "" : Number(input.value);
    }, false);
});

elements.entries.addEventListener("change", (event) => {
    const input = event.target.closest("[data-field]");
    const entryElement = event.target.closest(".entry");

    if (!input || !entryElement) {
        return;
    }

    const field = input.dataset.field;
    updateEntry(entryElement.dataset.id, (entry) => {
        if (field === "enabled") {
            entry.enabled = input.checked;
        } else if (field === "form") {
            entry.form = input.value;
            const supported = Object.keys(KEYWORDS).filter((keyword) => KEYWORDS[keyword].forms.includes(entry.form));
            const retained = entry.keywords.filter((keyword) => supported.includes(keyword));
            entry.keywords = entry.form === "around" ? retained : retained.slice(0, 1);

            if (entry.keywords.length === 0) {
                entry.keywords = [entry.form === "around" ? "functions" : supported[0]];
            }

            if (entry.keywords.includes("anything")) {
                entry.countMode = "max";
            }
        } else if (field === "keyword") {
            if (entry.form === "around") {
                entry.keywords = [...entryElement.querySelectorAll('[data-field="keyword"]:checked')].map((box) => box.value);
            } else {
                entry.keywords = input.checked ? [input.value] : [];

                for (const box of entryElement.querySelectorAll('[data-field="keyword"]')) {
                    box.checked = input.checked && box === input;
                }

                if (input.checked && input.value === "anything") {
                    entry.countMode = "max";
                }
            }
        } else if (field === "countMode") {
            entry.countMode = input.value;
        }
    }, ["enabled", "form", "keyword", "countMode"].includes(field));
});

elements.entries.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");

    if (!button) {
        return;
    }

    const id = button.closest(".entry").dataset.id;
    const action = button.dataset.action;
    let focusTargetId;

    updateEntry(id, (entry, index) => {
        if (action === "toggle") {
            entry.expanded = !entry.expanded;
        } else if (action === "remove") {
            state.entries.splice(index, 1);
            focusTargetId = state.entries[index]?.id ?? state.entries.at(-1)?.id;
        } else {
            const destination = action === "move-up" ? index - 1 : index + 1;
            [state.entries[index], state.entries[destination]] = [state.entries[destination], state.entries[index]];
        }
    }, true, action !== "toggle");

    if (action === "remove") {
        const focusTarget = focusTargetId ? document.getElementById(`${focusTargetId}-expand`) : elements.add;
        focusTarget.focus({ preventScroll: true });
    }
});

elements.settingsForm.addEventListener("change", (event) => {
    if (event.target === elements.severity) {
        state.severity = elements.severity.value;
        markCustomized();
        render();
    }

    if (event.target === elements.namesEnabled) {
        state.testCallNamesEnabled = elements.namesEnabled.checked;
        markCustomized();

        if (state.testCallNamesEnabled) {
            elements.names.focus();
        }

        render();
    }
});

elements.names.addEventListener("beforeinput", (event) => {
    if (!state.testCallNamesEnabled) {
        event.preventDefault();
    }
});

elements.names.addEventListener("keydown", (event) => {
    if (!state.testCallNamesEnabled && event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
    }
});

elements.names.addEventListener("input", () => {
    if (!state.testCallNamesEnabled) {
        elements.names.value = state.testCallNames;

        return;
    }

    state.testCallNames = elements.names.value;
    markCustomized();
    render();
});

elements.form.addEventListener("submit", (event) => event.preventDefault());
elements.settingsForm.addEventListener("submit", (event) => event.preventDefault());


/**
 * Expands or collapses every configured spacing entry.
 * @param {boolean} expanded Whether each entry should be expanded.
 * @returns {void}
 */
function setAllExpanded(expanded) {
    for (const entry of state.entries) {
        entry.expanded = expanded;
    }

    render({ rebuild: true });
}


elements.expandAll.addEventListener("click", () => setAllExpanded(true));
elements.collapseAll.addEventListener("click", () => setAllExpanded(false));

elements.showDashes.addEventListener("change", () => {
    showDashes = elements.showDashes.checked;
    renderedSignature = "";
    renderPreview();
});

elements.add.addEventListener("click", () => {
    state.entries.push(createEntry({ enabled: true, expanded: true }));
    markCustomized();
    render({ rebuild: true });
    elements.entries.lastElementChild?.querySelector(".entry-body select")?.focus();
});

elements.preset.addEventListener("change", () => {
    const value = elements.preset.value;

    if (!value) {
        return;
    }

    state = value === "all" ? createAllSupportedState() : createPresetState(value);
    render({ rebuild: true });
    elements.preset.focus();
});

elements.reset.addEventListener("click", () => {
    state = createInitialState();
    view = "formatted";
    document.querySelectorAll("[data-view]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.view === "formatted")));
    render({ rebuild: true });
});

document.querySelectorAll("[data-view]").forEach((button) => {
    button.addEventListener("click", () => {
        view = button.dataset.view;
        document.querySelectorAll("[data-view]").forEach((candidate) => candidate.setAttribute("aria-pressed", String(candidate === button)));
        renderPreview();
    });
});


/**
 * Selects a sample file, updates its tab state, and refreshes the preview.
 * @param {number} index Sample index to select.
 * @param {boolean} [focus=false] Whether to move keyboard focus to the selected tab.
 * @returns {void}
 */
function selectSample(index, focus = false) {
    sampleIndex = (index + SAMPLES.length) % SAMPLES.length;

    for (const [tabIndex, tab] of elements.tabs.entries()) {
        const selected = tabIndex === sampleIndex;
        tab.setAttribute("aria-selected", String(selected));
        tab.tabIndex = selected ? 0 : -1;
    }

    elements.previewPanel.setAttribute("aria-labelledby", elements.tabs[sampleIndex].id);
    renderedSignature = "";
    renderPreview();

    if (focus) {
        elements.tabs[sampleIndex].focus();
    }
}


elements.tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => selectSample(index));
    tab.addEventListener("keydown", (event) => {
        const destinations = {
            ArrowRight: index + 1,
            ArrowLeft: index - 1,
            Home: 0,
            End: SAMPLES.length - 1
        };

        if (event.key in destinations) {
            event.preventDefault();
            selectSample(destinations[event.key], true);
        }
    });
});


/**
 * Plays the copy button's success animation.
 * @returns {void}
 */
function animateCopyButton() {
    clearTimeout(animationTimer);
    elements.copyConfig.classList.remove("is-celebrating");
    void elements.copyConfig.offsetWidth;
    elements.copyConfig.classList.add("is-celebrating");
    animationTimer = setTimeout(() => elements.copyConfig.classList.remove("is-celebrating"), 1200);
}


/**
 * Resets copy-button text and its live status message.
 * @returns {void}
 */
function resetCopyFeedback() {
    clearTimeout(copyTimer);
    elements.copyLabel.textContent = "Copy config";
    elements.copyStatus.textContent = "";
}


/**
 * Announces a copy result through the page's live region.
 * @param {string} message Message to announce.
 * @returns {void}
 */
function announceCopy(message) {
    const announcement = message === lastCopyAnnouncement ? `${message}\u00a0` : message;
    lastCopyAnnouncement = message;
    elements.copyStatus.textContent = "";
    requestAnimationFrame(() => {
        elements.copyStatus.textContent = announcement;
    });
}


/**
 * Copies text to the clipboard and presents success or failure feedback.
 * @param {string} text Text to copy.
 * @returns {Promise<void>}
 */
async function copyText(text) {
    try {
        await navigator.clipboard.writeText(text);
        clearTimeout(copyTimer);
        elements.copyLabel.textContent = "Copied";
        announceCopy("Copied");
        copyTimer = setTimeout(resetCopyFeedback, 2200);
        animateCopyButton();
    } catch {
        clearTimeout(copyTimer);
        elements.copyLabel.textContent = "Copy failed";
        announceCopy("Copy failed. Select the code and copy it manually.");
        copyTimer = setTimeout(resetCopyFeedback, 3200);
    }
}


elements.copyConfig.addEventListener("click", () => {
    resetCopyFeedback();
    animateCopyButton();
    const config = generateFlatConfig(state);

    if (config) {
        copyText(config);
    }
});


/**
 * Renders the initial interface and loads the preview engine.
 * @returns {Promise<void>}
 */
async function start() {
    render({ rebuild: true });

    try {
        engine = await createPreviewEngine();
        engineError = undefined;
    } catch (error) {
        engineError = `The real ESLint engine could not load: ${error.message}`;
    }

    renderPreview();
}


start();
