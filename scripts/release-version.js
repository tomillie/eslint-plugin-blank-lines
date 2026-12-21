import { execFileSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";


const level = process.argv[2];

if (level !== "minor" && level !== "major") {
    throw new Error("Release version level must be minor or major.");
}

const branch = execFileSync("git", ["branch", "--show-current"], { encoding: "utf8" }).trim();

if (branch !== "master") {
    throw new Error(`Run release-${level} from master; current branch is ${branch || "detached HEAD"}.`);
}

const npmCli = process.env.npm_execpath;

if (!npmCli) {
    throw new Error("Run this task through npm run.");
}


function assertReleaseRepository() {
    const status = execFileSync("git", ["status", "--porcelain", "--untracked-files=all"], { encoding: "utf8" });

    if (status) {
        throw new Error("Release requires a clean working tree.");
    }

    execFileSync("git", [
        "fetch",
        "--quiet",
        "origin",
        "+refs/heads/master:refs/remotes/origin/master"
    ]);

    const localHead = execFileSync("git", ["rev-parse", "--verify", "HEAD"], { encoding: "utf8" }).trim();
    const originMaster = execFileSync("git", ["rev-parse", "--verify", "refs/remotes/origin/master"], {
        encoding: "utf8"
    }).trim();

    if (localHead !== originMaster) {
        throw new Error("Release requires local master to match origin/master.");
    }

    const currentBranch = execFileSync("git", ["branch", "--show-current"], { encoding: "utf8" }).trim();

    if (currentBranch !== "master") {
        throw new Error(`Run release-${level} from master; current branch is ${currentBranch || "detached HEAD"}.`);
    }
}


assertReleaseRepository();

const prompt = createInterface({ input: stdin, output: stdout });
const confirmation = await prompt.question(
    "This will push a new commit to master and trigger a public npm release if CI passes. Type 'yes' to continue: ",
);
prompt.close();

if (confirmation.trim().toLowerCase() !== "yes") {
    console.log("Release cancelled; no commit, tag, or push was made.");
    process.exitCode = 1;
} else {
    assertReleaseRepository();
    execFileSync(process.execPath, [npmCli, "version", level, "--tag-version-prefix=v"], { stdio: "inherit" });
    execFileSync("git", ["push", "origin", "master", "--follow-tags"], { stdio: "inherit" });
}
