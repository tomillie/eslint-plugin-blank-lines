/**
 * Installs the minimal `process` API expected by browser-loaded dependencies.
 * @returns {void}
 */
export function installBrowserShims() {
    const processShim = globalThis.process ?? {};

    processShim.env ??= {};
    processShim.browser = true;
    processShim.cwd ??= () => "/";
    processShim.hrtime ??= (start) => {
        const now = Math.floor(performance.now() * 1e6);

        return start === undefined ? [0, now] : [0, now - start[1]];
    };
    globalThis.process = processShim;
}
