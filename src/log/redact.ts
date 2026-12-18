const SECRET_KEYS = [
  "ANTHROPIC_API_KEY",
  "OPENAI_API_KEY",
  "GITHUB_TOKEN",
  "GH_TOKEN",
  "COPILOT_GITHUB_TOKEN",
  "CURSOR_API_KEY",
  "XAI_API_KEY",
  "GROK_API_KEY",
];

export function redact(text: string, env: NodeJS.ProcessEnv = process.env): string {
  let next = text;
  for (const key of SECRET_KEYS) {
    const value = env[key];
    if (value && value.length >= 6) {
      next = next.split(value).join(`[redacted ${key}]`);
    }
  }
  return next.replace(/(api[_-]?key|token|secret)\s*[:=]\s*['"]?([^\s'"]+)/gi, "$1=[redacted]");
}
