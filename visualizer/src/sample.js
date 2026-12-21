/** Example source demonstrating imports, functions, and nested statements. */
const exampleSource = `import { readFile } from "node:fs/promises";
import { join } from "node:path";
const cache = new Map();
const limit = 10;
const template = \`first
second\`;
async function readConfig(path) {
    const cached = cache.get(path);
    if (cached) {
        return cached;
    }
    return readFile(path, "utf8");
}
const writeConfig = async (path, value) => {
    cache.set(path, value);
    return value;
};
async function loadConfig() {
    try {
        const path = join("config", "example.json");
        await writeConfig(path, "{}");
        for (const key of cache.keys()) {
            console.log(key);
        }
        switch (limit) {
            case 10:
                return readConfig(path);
            default:
                return null;
        }
    } catch (error) {
        console.error(error);
        return null;
    }
}
export { cache, limit, template };
export { readConfig, writeConfig, loadConfig };
`;

/** Example source demonstrating classes, fields, methods, and static blocks. */
const repositorySource = `const values = new Map();
class Repository {
    prefix = "item";
    suffix = "value";
    static instances = 0;
    static {
        this.ready = true;
    }
    constructor(limit) {
        this.limit = limit;
        Repository.instances += 1;
    }
    find(id) {
        const key = this.prefix + id;
        if (!key) {
            return null;
        }
        return values.get(key);
    }
    save(id, value) {
        values.set(id, value);
        return value;
    }
}
const MemoryRepository = class extends Repository {
    clear() {
        values.clear();
    }
    size() {
        return values.size;
    }
};
export { MemoryRepository, Repository };
`;

/** Example source demonstrating test-call spacing. */
const testSource = `import { Repository } from "./repository.js";
const createRepository = () => new Repository(10);
describe("repository", () => {
    const repository = createRepository();
    it("finds a value", () => {
        const result = repository.find("one");
        return result;
    });
    test("saves a value", () => {
        const saved = repository.save("one", 1);
        return saved;
    });
});
test("runs a top-level test", () => {
    return createRepository();
});
test("separates top-level tests", () => {
    return true;
});
`;


/** Sample files presented in the visualizer's preview tabs. */
export const SAMPLES = [
    { id: "example", name: "example.js", source: exampleSource },
    { id: "repository", name: "repository.js", source: repositorySource },
    { id: "repository-test", name: "repository.test.js", source: testSource }
];


/** Source text of the first built-in sample. */
export const SAMPLE_SOURCE = SAMPLES[0].source;


/** Alias for all sample files, retained for consumers of the visualizer module. */
export const SAMPLE_FILES = SAMPLES;
