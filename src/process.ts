import { spawn } from "node:child_process";

export interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

export interface RunOptions {
  cwd: string;
  /** Capture output instead of streaming it to the terminal. */
  capture: boolean;
}

/** Runs argv arrays, without a shell except for package managers on Windows. The only way the scaffolder starts processes. */
export interface ProcessRunner {
  run(argv: readonly string[], opts: RunOptions): Promise<RunResult>;
}

/**
 * On Windows, package managers are `.cmd` files, which Node only starts through a shell (`EINVAL` otherwise).
 * Returns the line for cmd.exe, or undefined to spawn argv directly. Our package-manager arguments are
 * constants from `pm.ts` and the templates and need no quoting; anything else is refused, not escaped.
 */
export function shellLine(argv: readonly string[], platform: NodeJS.Platform = process.platform): string | undefined {
  if (platform !== "win32" || argv[0] === "git") return undefined;
  const unsafe = argv.find((arg) => !/^[\w@+=:,./-]+$/.test(arg));
  if (unsafe !== undefined) throw new Error(`Can't pass ${JSON.stringify(unsafe)} to cmd.exe safely.`);
  return argv.join(" ");
}

export const spawnRunner: ProcessRunner = {
  run(argv, { cwd, capture }) {
    return new Promise((resolve) => {
      const [cmd = "", ...args] = argv;
      const line = shellLine(argv);
      const stdio = capture ? "pipe" : "inherit";
      let stdout = "";
      let stderr = "";
      let settled = false;
      const done = (result: RunResult): void => {
        if (settled) return;
        settled = true;
        resolve(result);
      };
      const child = line === undefined ? spawn(cmd, args, { cwd, shell: false, stdio }) : spawn(line, { cwd, shell: true, stdio });
      child.stdout?.on("data", (chunk: Buffer) => (stdout += chunk.toString()));
      child.stderr?.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
      child.on("error", (err: NodeJS.ErrnoException) => {
        done({ code: err.code === "ENOENT" ? 127 : 1, stdout, stderr: `${stderr}${err.message}` });
      });
      child.on("close", (code) => {
        done({ code: code ?? 1, stdout, stderr });
      });
    });
  },
};
