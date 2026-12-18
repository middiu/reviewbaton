import readline from "node:readline/promises";
import { stdin, stdout } from "node:process";
import type { Ui, UiState } from "./types.js";
import { formatDuration } from "../util/duration.js";

export class PlainUi implements Ui {
  private state?: UiState;

  start(state: UiState): void {
    this.state = state;
    this.print(`reviewbaton  ${state.project}  ${state.branch}`);
    this.print(`developer    ${state.developer}`);
    this.print(`reviewer     ${state.reviewer}`);
  }

  update(patch: Partial<UiState>): void {
    if (!this.state) return;
    this.state = { ...this.state, ...patch };
    if (patch.phase || patch.status || patch.iteration) {
      this.print(
        `iteration ${this.state.iteration}/${this.state.maxIterations}  phase ${this.state.phase}  status ${this.state.status}`,
      );
    }
    if (patch.counts || patch.unparsed) {
      if (this.state.unparsed || !this.state.counts) {
        this.print("findings     unparsed review");
      } else {
        const c = this.state.counts;
        this.print(`findings     P0 ${c.P0}  P1 ${c.P1}  P2 ${c.P2}`);
      }
    }
    if (patch.message) this.print(patch.message);
  }

  log(line: string): void {
    this.print(`  ${line}`);
  }

  stop(): void {
    if (!this.state) return;
    const elapsed = formatDuration(Date.now() - this.state.startedAt);
    this.print(`elapsed      ${elapsed}`);
  }

  async confirm(question: string, defaultYes = true): Promise<boolean> {
    if (!stdin.isTTY) return defaultYes;
    const rl = readline.createInterface({ input: stdin, output: stdout });
    try {
      const suffix = defaultYes ? "[Y/n]" : "[y/N]";
      const answer = (await rl.question(`${question} ${suffix} `)).trim().toLowerCase();
      if (!answer) return defaultYes;
      return answer === "y" || answer === "yes";
    } finally {
      rl.close();
    }
  }

  private print(line: string): void {
    stdout.write(`${line}\n`);
  }
}

export function printRecap(state: UiState, handoffPath: string): void {
  const counts = state.unparsed || !state.counts ? "unparsed" : `P0 ${state.counts.P0}  P1 ${state.counts.P1}  P2 ${state.counts.P2}`;
  stdout.write(
    [
      `reviewbaton  ${state.phase === "done" ? "done" : state.phase}`,
      `iterations   ${state.iteration} / ${state.maxIterations}`,
      `developer    ${state.developer}${state.session ? `  session ${state.session}` : ""}`,
      `reviewer     ${state.reviewer}`,
      `findings     ${counts}`,
      `handoff      ${handoffPath}  status=${state.status}`,
      "",
    ].join("\n"),
  );
}
