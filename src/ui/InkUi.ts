import React from "react";
import { render } from "ink";
import { App } from "./App.js";
import type { Ui, UiState } from "./types.js";
import { PlainUi } from "./Plain.js";
import { restoreTerminalInput } from "./terminal.js";

export class InkUi implements Ui {
  private state?: UiState;
  private instance?: ReturnType<typeof render>;
  private fallback = new PlainUi();
  private handoffPath: string;
  private onQuit: () => void;

  constructor(handoffPath: string, onQuit: () => void) {
    this.handoffPath = handoffPath;
    this.onQuit = onQuit;
  }

  start(state: UiState): void {
    this.state = state;
    try {
      this.instance = render(
        React.createElement(App, {
          state,
          handoffPath: this.handoffPath,
          onQuit: this.onQuit,
        }),
      );
    } catch {
      this.instance = undefined;
      this.fallback.start(state);
    }
  }

  update(patch: Partial<UiState>): void {
    if (!this.state) return;
    this.state = { ...this.state, ...patch };
    if (!this.instance) {
      this.fallback.update(patch);
      return;
    }
    this.instance.rerender(
      React.createElement(App, {
        state: this.state,
        handoffPath: this.handoffPath,
        onQuit: this.onQuit,
      }),
    );
  }

  log(line: string): void {
    if (!this.state) return;
    const activity = [...this.state.activity, line].slice(-200);
    this.update({ activity });
  }

  async stop(): Promise<void> {
    const instance = this.instance;
    this.instance = undefined;
    if (!instance) {
      restoreTerminalInput();
      return;
    }
    instance.unmount();
    await instance.waitUntilExit();
    restoreTerminalInput();
  }

  confirm(question: string, defaultYes = true): Promise<boolean> {
    restoreTerminalInput();
    return this.fallback.confirm(question, defaultYes);
  }
}

export function canUseTui(): boolean {
  return Boolean(process.stdout.isTTY && process.stdin.isTTY && process.env.TERM !== "dumb");
}
