export function restoreTerminalInput(): void {
  const stdin = process.stdin;
  if (!stdin.isTTY) return;
  if (typeof stdin.setRawMode === "function") stdin.setRawMode(false);
  stdin.ref();
  stdin.resume();
}
