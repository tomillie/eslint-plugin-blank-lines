import { expect, test } from "@playwright/test";
import { createRequire } from "node:module";


const require = createRequire(import.meta.url);
const axePath = require.resolve("axe-core/axe.min.js");


test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto("/");
    await expect(page.locator("#preview-summary")).not.toHaveText("Loading ESLint…");
    await expect(page.locator("#preview-error")).toBeHidden();
});

test("preset query parameter preselects a preset", async ({ page }) => {
    await page.goto("/?preset=spacious");

    await expect(page.getByLabel("Preset", { exact: true })).toHaveValue("spacious");
    await expect(page.locator("#severity")).toHaveValue("warn");
    await expect(page.locator(".entry")).not.toHaveCount(0);
    await expect(page.locator("#config-output")).toContainText("blankLines.configs.spacious");
});

test("unknown preset query parameters leave the default state unchanged", async ({ page }) => {
    await page.goto("/?preset=unknown");

    await expect(page.getByLabel("Preset", { exact: true })).toHaveValue("");
    await expect(page.locator(".entry")).toHaveCount(0);
});


test("new rules are enabled and expanded while enabled and expanded stay independent", async ({ page }) => {
    await expect(page.locator(".entry")).toHaveCount(0);
    await page.getByRole("button", { name: "Add spacing rule" }).click();
    const enabled = page.getByRole("switch", { name: "Rule 1 enabled" });
    const expand = page.getByRole("button", { name: "Collapse rule 1" });
    await expect(enabled).toBeChecked();
    await expect(expand).toHaveAttribute("aria-expanded", "true");
    await expand.click();
    await expect(page.getByRole("button", { name: "Expand rule 1" })).toHaveAttribute("aria-expanded", "false");
    await expect(enabled).toBeChecked();
    await enabled.uncheck();
    await expect(page.getByRole("button", { name: "Expand rule 1" })).toHaveAttribute("aria-expanded", "false");
    await page.getByRole("button", { name: "Expand rule 1" }).click();
    await expect(enabled).not.toBeChecked();
    await expect(page.locator(".entry-body")).toBeVisible();
});


test("removing a rule focuses a remaining rule or the add button", async ({ page }) => {
    const add = page.getByRole("button", { name: "Add spacing rule" });
    await add.click();
    await add.click();

    await page.getByRole("button", { name: "Remove rule 1" }).click();
    await expect(page.locator(".entry-expand")).toBeFocused();

    await page.getByRole("button", { name: "Remove rule 1" }).click();
    await expect(add).toBeFocused();
});


test("an unchecked Anything option does not force maximum spacing", async ({ page }) => {
    await page.getByRole("button", { name: "Add spacing rule" }).click();
    const entry = page.locator(".entry");
    await entry.getByRole("combobox", { name: "Position" }).selectOption("between");

    await entry.getByRole("checkbox", { name: "Anything", exact: true }).evaluate((input) => {
        input.dispatchEvent(new Event("change", { bubbles: true }));
    });

    await expect(entry.getByRole("combobox", { name: "Blank lines" })).toHaveValue("exact");
});


test("changing a rule updates real highlighted preview and compact flat config", async ({ page }) => {
    const initial = await page.locator("#code-preview").textContent();
    await page.getByRole("button", { name: "Add spacing rule" }).click();
    await page.getByRole("spinbutton", { name: "Count" }).fill("2");
    await page.getByRole("spinbutton", { name: "Count" }).press("Tab");

    await expect(page.locator("#preview-summary")).toContainText("blank lines added");
    await expect(page.locator("#config-output")).toContainText("around: \"functions\"");
    await expect(page.locator("#config-output")).toContainText("exact: 2");
    await expect(page.locator("#code-preview .token").first()).toBeVisible();
    const addedRows = page.locator("#code-preview .blank-line.added");
    expect(await addedRows.count()).toBeGreaterThan(1);
    expect(await addedRows.evaluateAll((rows) => rows.every((row) => /^\d+$/.test(row.querySelector(".line-number").textContent)))).toBe(true);
    expect(await addedRows.evaluateAll((rows) => rows.every((row) => row.querySelector(".blank-line-marker")))).toBe(true);
    expect(await addedRows.first().locator(".blank-line-marker").evaluate((marker) => {
        const source = marker.parentElement.querySelector(".line-source").getBoundingClientRect();
        const line = marker.getBoundingClientRect();

        return Math.abs(line.left - source.left) < 1 && line.left > marker.parentElement.getBoundingClientRect().left;
    })).toBe(true);
    expect(await page.locator("#code-preview").textContent()).not.toBe(initial);
    expect(await page.locator("#config-output").evaluate((element) => getComputedStyle(element.parentElement).fontSize)).toBe("11px");
});


test("rule names and position options use sentence case", async ({ page }) => {
    await page.getByRole("button", { name: "Add spacing rule" }).click();
    await expect(page.locator(".entry-name")).toHaveText("Around functions");
    await page.getByRole("combobox", { name: "Position" }).selectOption("before");
    await page.getByRole("checkbox", { name: "Returns", exact: true }).check();
    await expect(page.locator(".entry-name")).toHaveText("Before returns");
    await expect(page.getByRole("combobox", { name: "Position" }).locator("option")).toHaveText(["After", "Around", "Before", "Between"]);

    await page.getByRole("checkbox", { name: "Constructor", exact: true }).check();
    await expect(page.locator(".entry-name")).toHaveText("Before constructor");
    await expect(page.locator("#config-output")).toContainText("before: \"constructor\"");
    await page.getByRole("tab", { name: "repository.js", exact: true }).click();
    await expect(page.locator("#preview-summary")).toHaveText("1 blank line added");
    await expect(page.locator("#preview-error")).toBeHidden();

    await page.getByRole("combobox", { name: "Position" }).selectOption("between");
    await page.getByRole("checkbox", { name: "Test calls", exact: true }).check();
    await expect(page.locator(".entry-name")).toHaveText("Between test calls");
});


test("dash visibility preserves numeric empty-line gutters", async ({ page }) => {
    await page.getByRole("button", { name: "Add spacing rule" }).click();
    await page.getByRole("spinbutton", { name: "Count" }).fill("2");
    await page.getByRole("spinbutton", { name: "Count" }).press("Tab");
    const added = page.locator("#code-preview .blank-line.added");
    await expect(added).toHaveCount(8);
    await expect(added.locator(".blank-line-marker")).toHaveCount(8);
    const numbers = await added.locator(".line-number").allTextContents();

    await page.getByRole("checkbox", { name: "Show dashes" }).uncheck();
    await expect(added.locator(".blank-line-marker")).toHaveCount(0);
    await expect(added.first()).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(added).toHaveCount(8);
    expect(await added.locator(".line-number").allTextContents()).toEqual(numbers);
    expect(numbers.every((number) => /^\d+$/.test(number))).toBe(true);

    await page.getByRole("checkbox", { name: "Show dashes" }).check();
    await expect(added.locator(".blank-line-marker")).toHaveCount(8);
});


test("range configuration labels each affected gap with its effective allowed counts", async ({ page }) => {
    await expect(page.locator(".code-range-badge")).toHaveCount(0);
    await page.getByRole("button", { name: "Add spacing rule" }).click();
    await page.getByRole("combobox", { name: "Blank lines" }).selectOption("range");
    await page.getByRole("spinbutton", { name: "Minimum" }).fill("1");
    await page.getByRole("spinbutton", { name: "Maximum" }).fill("3");
    await page.getByRole("spinbutton", { name: "Maximum" }).press("Tab");

    await expect(page.locator(".code-range-badge")).toHaveCount(4);
    await expect(page.locator(".code-range-badge")).toHaveText(["1–3 allowed", "1–3 allowed", "1–3 allowed", "1–3 allowed"]);
    await expect(page.locator(".code-range-badge").first()).toHaveAttribute("aria-label", "1 to 3 blank lines allowed here");
    const added = page.locator("#code-preview .blank-line.added");
    await expect(added).toHaveCount(4);
    const rangeNumbers = await added.locator(".line-number").allTextContents();
    expect(rangeNumbers.every((number) => /^\d+$/.test(number))).toBe(true);
    expect(await page.locator("#code-preview .code-line").count()).toBe(41);

    await page.getByRole("button", { name: "Add spacing rule" }).click();
    const second = page.locator(".entry").nth(1);
    await second.getByRole("combobox", { name: "Position" }).selectOption("between");
    await second.getByRole("checkbox", { name: "Anything", exact: true }).check();
    await second.getByRole("spinbutton", { name: "Maximum" }).fill("2");
    await second.getByRole("spinbutton", { name: "Maximum" }).press("Tab");
    await expect(page.locator(".code-range-badge")).toHaveText(["1–2 allowed", "1–2 allowed", "1–2 allowed", "1–2 allowed"]);

    await page.getByRole("checkbox", { name: "Show dashes" }).uncheck();
    await expect(page.locator(".code-range-badge")).toHaveCount(0);
    await expect(page.locator(".blank-line-marker")).toHaveCount(0);
});


test("minimum and zero-minimum constraints show their respective preview rows", async ({ page }) => {
    await page.getByRole("button", { name: "Add spacing rule" }).click();
    await page.getByRole("combobox", { name: "Blank lines" }).selectOption("min");
    await page.getByRole("spinbutton", { name: "Minimum" }).fill("2");
    await page.getByRole("spinbutton", { name: "Minimum" }).press("Tab");
    await expect(page.locator(".code-range-badge")).toHaveText(["≥ 2 allowed", "≥ 2 allowed", "≥ 2 allowed", "≥ 2 allowed"]);
    await expect(page.locator("#code-preview .blank-line.added")).toHaveCount(8);
    await expect(page.locator(".illustrative-line")).toHaveCount(0);

    await page.getByRole("combobox", { name: "Blank lines" }).selectOption("max");
    await page.getByRole("spinbutton", { name: "Maximum" }).fill("2");
    await page.getByRole("spinbutton", { name: "Maximum" }).press("Tab");
    await expect(page.locator("#preview-summary")).toHaveText("No whitespace changes");
    await expect(page.locator(".code-range-badge")).toHaveText(["0–2 allowed", "0–2 allowed", "0–2 allowed", "0–2 allowed"]);
    await expect(page.locator(".illustrative-line")).toHaveCount(4);
    await expect(page.locator(".illustrative-line .blank-line-marker")).toHaveCount(4);
    await expect(page.locator(".illustrative-line .code-range-badge")).toHaveCount(4);
    await expect(page.locator(".constraint-boundary")).toHaveCount(0);
    expect(await page.locator(".illustrative-line").evaluateAll((rows) => rows.every((row) => {
        const badge = row.querySelector(".code-range-badge");
        const marker = row.querySelector(".blank-line-marker");
        const source = row.querySelector(".line-source").getBoundingClientRect();

        return row.classList.contains("blank-line") && badge && marker &&
            Math.abs(marker.getBoundingClientRect().left - source.left) < 1 &&
            Math.abs(badge.getBoundingClientRect().top - row.getBoundingClientRect().top) < 4;
    }))).toBe(true);

    await page.getByRole("combobox", { name: "Blank lines" }).selectOption("range");
    await page.getByRole("spinbutton", { name: "Minimum" }).fill("0");
    await page.getByRole("spinbutton", { name: "Maximum" }).fill("2");
    await page.getByRole("spinbutton", { name: "Maximum" }).press("Tab");
    await expect(page.locator(".illustrative-line")).toHaveCount(4);
    await expect(page.locator(".code-range-badge")).toHaveText(["0–2 allowed", "0–2 allowed", "0–2 allowed", "0–2 allowed"]);

    await page.getByRole("spinbutton", { name: "Minimum" }).fill("2");
    await page.getByRole("spinbutton", { name: "Maximum" }).fill("3");
    await page.getByRole("spinbutton", { name: "Maximum" }).press("Tab");
    await expect(page.locator(".illustrative-line")).toHaveCount(0);
    await expect(page.locator("#code-preview .blank-line.added")).toHaveCount(8);
    await expect(page.locator(".code-range-badge")).toHaveText(["2–3 allowed", "2–3 allowed", "2–3 allowed", "2–3 allowed"]);

    await page.getByRole("spinbutton", { name: "Minimum" }).fill("0");
    await page.getByRole("spinbutton", { name: "Maximum" }).fill("2");
    await page.getByRole("spinbutton", { name: "Maximum" }).press("Tab");
    await page.getByRole("checkbox", { name: "Show dashes" }).uncheck();
    await expect(page.locator(".code-range-badge")).toHaveCount(0);
    await expect(page.locator(".blank-line-marker")).toHaveCount(0);
    await expect(page.locator(".illustrative-line")).toHaveCount(4);
});


test("preview legends stay on opposite sides of the footer", async ({ page }) => {
    const footer = await page.locator(".preview-footer").boundingBox();
    const added = await page.locator(".preview-footer > span").first().boundingBox();
    const badges = await page.locator(".range-legend").boundingBox();

    expect(Math.abs(added.x - footer.x - 22)).toBeLessThan(1);
    expect(Math.abs(badges.x + badges.width - footer.x - footer.width + 22)).toBeLessThan(1);
    expect(badges.x).toBeGreaterThan(added.x + added.width);
});


test("bulk card buttons preserve enabled state and preset export", async ({ page }) => {
    const expandAll = page.getByRole("button", { name: "Expand all", exact: true });
    const collapseAll = page.getByRole("button", { name: "Collapse all", exact: true });
    await expect(expandAll).toBeDisabled();
    await expect(collapseAll).toBeDisabled();
    await page.getByLabel("Preset", { exact: true }).selectOption("conventional");
    const entries = page.locator(".entry");
    const count = await entries.count();
    await expect(expandAll).toBeEnabled();
    await expect(collapseAll).toBeDisabled();
    await expandAll.click();
    await expect(page.locator(".entry-body:visible")).toHaveCount(count);
    await expect(page.locator(".entry-toggle:checked")).toHaveCount(count);
    await expect(page.locator("#config-output")).toContainText("blankLines.configs.conventional");
    await expect(expandAll).toBeDisabled();
    await expect(collapseAll).toBeEnabled();

    await page.getByRole("button", { name: "Collapse rule 1" }).click();
    await expect(expandAll).toBeEnabled();
    await expect(collapseAll).toBeEnabled();
    await expandAll.click();
    await expect(page.locator(".entry-body:visible")).toHaveCount(count);
    await page.getByRole("switch", { name: "Rule 1 enabled" }).uncheck();
    await collapseAll.click();
    await expect(page.locator(".entry-body:visible")).toHaveCount(0);
    await expect(page.getByRole("switch", { name: "Rule 1 enabled" })).not.toBeChecked();
    await expect(page.locator(".entry-toggle:checked")).toHaveCount(count - 1);
    await expect(collapseAll).toBeDisabled();
});


test("all four presets load collapsed rules and export named configs until changed", async ({ page }) => {
    for (const name of ["spacious", "conventional", "flexible", "minimal"]) {
        await page.getByLabel("Preset", { exact: true }).selectOption(name);
        await expect(page.locator(".entry")).not.toHaveCount(0);
        await expect(page.locator(".entry-body:visible")).toHaveCount(0);
        await expect(page.locator(".entry-toggle:checked")).toHaveCount(await page.locator(".entry").count());
        await expect(page.locator("#severity")).toHaveValue("warn");
        await expect(page.locator("#config-output")).toHaveText(`import blankLines from "eslint-plugin-blank-lines";\n\nexport default [blankLines.configs.${name}];\n`);
        await page.getByRole("button", { name: "Expand rule 1" }).click();
        await expect(page.locator("#config-output")).toContainText(`blankLines.configs.${name}`);
        await page.getByRole("button", { name: "Collapse rule 1" }).click();
    }

    await page.getByLabel("Preset", { exact: true }).selectOption("minimal");
    await page.getByRole("switch", { name: "Rule 1 enabled" }).uncheck();
    await expect(page.locator("#config-output")).not.toContainText("blankLines.configs.minimal");
    await page.getByRole("switch", { name: "Rule 1 enabled" }).check();
    await page.getByRole("button", { name: "Expand rule 1" }).click();
    await page.getByRole("combobox", { name: "Blank lines" }).selectOption("max");
    await page.getByRole("spinbutton", { name: "Maximum" }).fill("2");
    await expect(page.locator("#config-output")).not.toContainText("blankLines.configs.minimal");
    await expect(page.locator("#config-output")).toContainText("max: 2");
});


test("Add all supported is available in the preset picker", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.getByLabel("Preset", { exact: true }).selectOption("all");

    await expect(page.locator(".entry")).toHaveCount(14);
    await expect(page.locator(".entry-toggle:checked")).toHaveCount(14);
    await expect(page.locator(".entry-body:visible")).toHaveCount(0);
    await expect(page.locator("#preview-error")).toBeHidden();
    await expect(page.locator("#config-output")).toContainText("between: \"anything\"");
    expect(errors).toEqual([]);
});


test("three file tabs update the preview and support arrow keys", async ({ page }) => {
    const tabs = page.getByRole("tab");
    await expect(tabs).toHaveCount(3);
    const first = await page.locator("#code-preview").textContent();
    await page.getByRole("tab", { name: "repository.js", exact: true }).click();
    const second = await page.locator("#code-preview").textContent();
    expect(second).not.toBe(first);
    expect(second).toContain("class Repository");
    await page.getByRole("tab", { name: "repository.js", exact: true }).press("ArrowRight");
    await expect(page.getByRole("tab", { name: "repository.test.js" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#code-preview")).toContainText("describe");
    await page.getByRole("tab", { name: "repository.test.js" }).press("Home");
    await expect(page.getByRole("tab", { name: "example.js" })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#code-preview-panel")).toHaveAttribute("aria-labelledby", "tab-example");
});


test("invalid configuration is announced and cannot be copied", async ({ page }) => {
    await page.getByRole("button", { name: "Add spacing rule" }).click();
    await page.getByRole("combobox", { name: "Blank lines" }).selectOption("range");
    await page.getByRole("spinbutton", { name: "Minimum" }).fill("3");
    await page.getByRole("spinbutton", { name: "Maximum" }).fill("2");
    await page.getByRole("spinbutton", { name: "Maximum" }).press("Tab");

    await expect(page.locator("#preview-error")).toContainText("Minimum cannot exceed maximum");
    await expect(page.locator(".code-range-badge")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Copy config" })).toBeDisabled();
    await expect(page.locator(".code-range-badge")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Copy preview code" })).toHaveCount(0);
    await expect(page.getByText("Read only", { exact: true })).toHaveCount(0);
});


test("custom test names have a distinct read-only state", async ({ page }) => {
    const names = page.getByRole("textbox", { name: "Test call names" });
    await expect(names).toHaveAttribute("readonly", "");
    await expect(names).toHaveAttribute("aria-disabled", "true");
    await expect(page.locator("#test-names-hint")).toBeHidden();
    await expect(names).toBeEditable({ editable: false });
    expect(await names.evaluate((element) => {
        const event = new KeyboardEvent("keydown", { key: "c", ctrlKey: true, bubbles: true, cancelable: true });
        element.dispatchEvent(event);

        return event.defaultPrevented;
    })).toBe(false);
    const readOnlyBackground = await names.evaluate((element) => getComputedStyle(element).backgroundColor);
    expect(readOnlyBackground).toBe("rgb(237, 240, 233)");
    await page.getByRole("checkbox", { name: "Custom test calls" }).check();
    await expect(names).not.toHaveAttribute("readonly", "");
    await expect(names).toBeEditable();
    await names.fill("spec, suite");
    await expect(page.locator("#config-output")).toContainText("testCallNames");
    await names.fill("");
    await expect(page.locator("#config-output")).toContainText("testCallNames: []");
    await page.getByRole("checkbox", { name: "Custom test calls" }).uncheck();
    await expect(page.locator("#config-output")).not.toContainText("testCallNames");
});


test("preset selection and reset synchronize custom test names and accessible state", async ({ page }) => {
    const names = page.getByRole("textbox", { name: "Test call names" });
    const enabled = page.getByRole("checkbox", { name: "Custom test calls" });
    const preset = page.getByLabel("Preset", { exact: true });

    for (const action of ["preset", "all", "reset"]) {
        await enabled.check();
        await expect(names).toBeFocused();
        await names.fill("");
        await names.pressSequentially("spec, suite");
        await names.evaluate((element) => element.setSelectionRange(4, 4));
        await names.pressSequentially("x");
        await expect(names).toBeFocused();
        await expect(names).toHaveValue("specx, suite");
        expect(await names.evaluate((element) => element.selectionStart)).toBe(5);
        await expect(page.locator("#config-output")).toContainText('testCallNames: ["specx", "suite"]');

        if (action === "reset") {
            await page.getByRole("button", { name: "Reset" }).click();
        } else {
            await preset.selectOption(action === "all" ? "all" : "conventional");
            await expect(preset).toBeFocused();
        }

        await expect(names).toHaveValue("describe, it, test");
        await expect(names).toHaveAttribute("readonly", "");
        await expect(names).toHaveAttribute("aria-disabled", "true");
        await expect(names).toHaveAttribute("aria-invalid", "false");
        await expect(enabled).not.toBeChecked();
        await expect(page.locator("#test-names-hint")).toBeHidden();
        await expect(page.locator("#config-output")).not.toContainText("testCallNames");

        await enabled.check();
        await expect(names).toBeFocused();
        await expect(page.locator("#config-output")).toContainText('testCallNames: ["describe", "it", "test"]');
        await enabled.uncheck();
    }
});


test("construct controls are aligned and single-select outside around", async ({ page }) => {
    await page.getByRole("button", { name: "Add spacing rule" }).click();
    await expect(page.getByRole("group", { name: "Constructs" }).getByRole("checkbox")).toHaveCount(4);
    await page.getByRole("combobox", { name: "Position" }).selectOption("between");
    const constructs = page.getByRole("group", { name: "Constructs" }).getByRole("checkbox");
    await expect(constructs).toHaveCount(7);
    const columns = await page.locator(".keyword-checkboxes").evaluate((element) => getComputedStyle(element).gridTemplateColumns);
    expect(columns.split(" ").length).toBeGreaterThan(1);
    await expect(page.getByText("Choose one construct; this position accepts a single keyword.")).toBeVisible();
    await constructs.nth(1).check();
    await expect(constructs.nth(0)).not.toBeChecked();
    await expect(constructs.nth(1)).toBeChecked();
    await expect(page.locator("#config-output")).toContainText("between: \"exports\"");
    await page.getByRole("combobox", { name: "Position" }).selectOption("around");
    await expect(page.getByText("Choose one construct; this position accepts a single keyword.")).toHaveCount(0);
    await page.getByRole("checkbox", { name: "Functions", exact: true }).check();
    await page.getByRole("checkbox", { name: "Classes", exact: true }).check();
    await expect(page.getByRole("checkbox", { name: "Functions", exact: true })).toBeChecked();
    await expect(page.getByRole("checkbox", { name: "Classes", exact: true })).toBeChecked();
    await page.getByRole("combobox", { name: "Position" }).selectOption("between");
    await constructs.nth(1).uncheck();
    await expect(page.locator("#preview-error")).toContainText("Choose at least one construct");
});


test("original preview does not depend on the lint engine", async ({ page }) => {
    await page.route("**/*", (route) => {
        const url = route.request().url();
        const engineRequest = url.includes("eslint_universal") || /\/lint(?:-[\w-]+)?\.js(?:\?|$)/.test(url) || url.includes("/src/lint.js");

        return engineRequest ? route.abort() : route.continue();
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Original", exact: true }).click();
    await expect(page.locator("#preview-error")).toBeHidden();
    await expect(page.locator("#preview-summary")).toHaveText("Unformatted source");
    await expect(page.locator("#code-preview")).toContainText("import");
    await page.getByRole("button", { name: "Formatted", exact: true }).click();
    await expect(page.locator("#preview-error")).toContainText("engine could not load");
    await expect(page.locator("#preview-summary")).toHaveText("Engine unavailable");
});


test("original samples contain no blank lines and formatted insertions are all marked", async ({ page }) => {
    await page.getByRole("button", { name: "Original", exact: true }).click();

    for (const tab of await page.getByRole("tab").all()) {
        await tab.click();
        await expect(page.locator("#code-preview .blank-line")).toHaveCount(0);
    await expect(page.locator("#line-count")).toHaveCount(0);
    await expect(page.getByText("Removed space", { exact: true })).toHaveCount(0);
    }

    await page.getByRole("tab", { name: "example.js", exact: true }).click();
    await page.getByRole("button", { name: "Formatted", exact: true }).click();
    await page.getByRole("button", { name: "Add spacing rule" }).click();
    await page.getByRole("spinbutton", { name: "Count" }).fill("2");
    await page.getByRole("spinbutton", { name: "Count" }).press("Tab");
    const added = page.locator("#code-preview .blank-line.added");
    await expect(added).toHaveCount(8);
    await expect(added.locator(".blank-line-marker")).toHaveCount(8);
});


test("settings panel is separate and copy button animates on click", async ({ page }) => {
    const controls = await page.locator(".controls-panel").boundingBox();
    const settings = await page.locator(".settings-panel").boundingBox();
    expect(settings.y).toBeGreaterThanOrEqual(controls.y + controls.height);
    expect(await page.locator(".settings-panel").evaluate((element) => element.parentElement.classList.contains("controls-column"))).toBe(true);
    expect(await page.locator(".controls-panel .settings-panel")).toHaveCount(0);
    const reset = await page.locator("#reset-button").boundingBox();
    const expand = await page.locator("#expand-all-button").boundingBox();
    const collapse = await page.locator("#collapse-all-button").boundingBox();
    expect(Math.abs(reset.y - expand.y)).toBeLessThan(2);
    expect(Math.abs(reset.y - collapse.y)).toBeLessThan(2);
    expect(reset.x).toBeLessThan(expand.x);
    expect(expand.x).toBeLessThan(collapse.x);
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.getByRole("button", { name: "Copy config" }).click();
    await expect(page.locator("#copy-config-button")).toHaveClass(/is-celebrating/);
    await expect(page.locator("#copy-config-label")).toHaveCSS("animation-name", "copy-label-shimmy");
    await expect(page.locator("#copy-config-label")).toHaveText("Copied");
    await expect(page.locator("#copy-status")).toHaveText("Copied");
    await expect(page.locator("#toast")).toHaveCount(0);
    await expect(page.locator("#copy-config-label")).toHaveText("Copy config", { timeout: 4000 });
    await expect(page.locator("#copy-status")).toHaveText("");
});


test("phone layout stacks controls, settings, and preview without overflow", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const controls = await page.locator(".controls-column").boundingBox();
    const preview = await page.locator(".preview-panel").boundingBox();
    expect(preview.y).toBeGreaterThan(controls.y + controls.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole("button", { name: "Add spacing rule" }).click();
    await expect(page.getByRole("switch", { name: "Rule 1 enabled" })).toBeVisible();
});


test("dense all-rules state fits a 320px phone", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.getByLabel("Preset", { exact: true }).selectOption("all");
    await expect(page.locator(".entry")).toHaveCount(14);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const overflowingControls = await page.locator(".entry input, .entry select, .entry button").evaluateAll((controls) =>
        controls.filter((control) => {
            const rect = control.getBoundingClientRect();

            return rect.left < 0 || rect.right > innerWidth;
        }).map((control) => control.outerHTML)
    );
    expect(overflowingControls).toEqual([]);
});


test("responsive page title stays on one line at every viewport and font scale", async ({ page }) => {
    await expect(page).toHaveTitle("eslint-plugin-blank-lines visualizer");
    await expect(page.locator("h1")).toHaveText("eslint-plugin-blank-lines visualizer");
    await expect(page.locator("h1 em")).toHaveText("visualizer");

    for (const rootSize of [16, 20, 24, 32]) {
        for (const width of [1440, 1024, 768, 600, 390, 320]) {
            await page.setViewportSize({ width, height: 900 });
            await page.evaluate((size) => {
                document.documentElement.style.fontSize = `${size}px`;
            }, rootSize);
            const title = page.locator("h1");
            const fits = await title.evaluate((element) => {
                const range = document.createRange();
                range.selectNodeContents(element);
                const text = range.getBoundingClientRect();
                const box = element.getBoundingClientRect();

                return text.left >= box.left - 1 && text.right <= box.right + 1 &&
                    box.height <= parseFloat(getComputedStyle(element).lineHeight) + 1;
            });
            expect(fits, `title fits at ${width}px with ${rootSize}px root font`).toBe(true);
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `page fits at ${width}px with ${rootSize}px root font`).toBe(true);
        }
    }

    await page.evaluate(() => {
        document.documentElement.style.fontSize = "";
    });
});


test("large supplied branding is used", async ({ page }) => {
    const logo = page.locator(".wordmark img");
    await expect(logo).toBeVisible();
    const box = await logo.boundingBox();
    expect(box.width).toBe(96);
    expect(box.height).toBe(96);
    expect(await logo.evaluate((image) => image.complete && image.naturalWidth === 1254 && image.naturalHeight === 1254)).toBe(true);
    await expect(page.locator('link[rel="icon"]')).toHaveAttribute("type", "image/svg+xml");
    await expect(page.getByRole("link", { name: "eslint-plugin-blank-lines home" })).toBeVisible();
    await expect(page.locator(".wordmark-copy strong")).toHaveText("eslint-plugin-blank-lines");
    await expect(page.locator(".wordmark-copy > span")).toHaveText("Configure ESLint blank-line rules with a live preview.");
    await expect(page.locator(".site-footer")).toHaveText("eslint-plugin-blank-lines by Tomillie");
});


test("full package name wordmark stays within its link at every viewport and font scale", async ({ page }) => {
    for (const rootSize of [16, 20, 24, 32]) {
        for (const width of [1440, 1024, 768, 600, 390, 320]) {
            await page.setViewportSize({ width, height: 900 });
            await page.evaluate((size) => {
                document.documentElement.style.fontSize = `${size}px`;
            }, rootSize);
            const fits = await page.locator(".wordmark").evaluate((link) => {
                const text = link.querySelector("strong");
                const range = document.createRange();
                range.selectNodeContents(text);
                const textBox = range.getBoundingClientRect();
                const linkBox = link.getBoundingClientRect();

                return textBox.left >= linkBox.left - 1 && textBox.right <= linkBox.right + 1;
            });
            expect(fits, `wordmark fits at ${width}px with ${rootSize}px root font`).toBe(true);
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `page fits at ${width}px with ${rootSize}px root font`).toBe(true);
        }
    }

    await page.evaluate(() => {
        document.documentElement.style.fontSize = "";
    });
});


test("generated page has no critical accessibility violations", async ({ page }) => {
    await page.getByLabel("Preset", { exact: true }).selectOption("conventional");
    await page.getByRole("button", { name: "Expand rule 1" }).click();
    await page.addScriptTag({ path: axePath });
    const results = await page.evaluate(async () => globalThis.axe.run(document, {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] }
    }));

    expect(results.violations.map((violation) => ({
        id: violation.id,
        impact: violation.impact,
        nodes: violation.nodes.map((node) => node.target)
    }))).toEqual([]);
});
