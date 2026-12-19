const MAX_LINE = 110;

export function summarizeAgentLine(cli: string, line: string): string | undefined {
  const trimmed = line.trim();
  if (!trimmed) return undefined;

  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      return summarizeJson(cli, JSON.parse(trimmed) as unknown);
    } catch {
      return undefined;
    }
  }

  if (looksLikeJsonNoise(trimmed)) return undefined;
  return clip(`${cli}  ${trimmed}`);
}

function summarizeJson(cli: string, value: unknown): string | undefined {
  if (!value || typeof value !== "object") return undefined;
  const event = value as Record<string, unknown>;
  const type = stringField(event, "type");
  const subtype = stringField(event, "subtype");

  if (subtype === "thinking_tokens" || type === "thinking") return undefined;
  if (type === "user") return undefined;
  if (type === "system" && subtype === "init") {
    const model = stringField(event, "model");
    return clip(`${cli}  started${model ? `  ${model}` : ""}`);
  }
  if (type === "system") return undefined;

  if (type === "assistant") {
    return summarizeAssistant(cli, event);
  }

  if (type === "result") {
    const error = stringField(event, "error") ?? stringField(event, "api_error");
    if (event.is_error === true || error) {
      return clip(`${cli}  ${stringField(event, "result") ?? error ?? "failed"}`);
    }
    const result = stringField(event, "result");
    return clip(`${cli}  ${result ? firstLine(result) : "finished"}`);
  }

  const tool = toolName(event);
  if (tool) return clip(`${cli}  ${tool}${toolTarget(event)}`);

  const text =
    stringField(event, "text") ??
    stringField(event, "message") ??
    stringField(event, "result") ??
    nestedText(event);
  if (text) return clip(`${cli}  ${firstLine(text)}`);

  const session = stringField(event, "session_id") ?? stringField(event, "sessionId");
  if (session && Object.keys(event).length <= 3) {
    return clip(`${cli}  session ${session}`);
  }

  return undefined;
}

function summarizeAssistant(cli: string, event: Record<string, unknown>): string | undefined {
  const message = event.message;
  const content =
    message && typeof message === "object"
      ? (message as Record<string, unknown>).content
      : event.content;
  if (!Array.isArray(content)) {
    const text = nestedText(event);
    return text ? clip(`${cli}  ${firstLine(text)}`) : undefined;
  }

  for (const part of content) {
    if (!part || typeof part !== "object") continue;
    const item = part as Record<string, unknown>;
    const partType = stringField(item, "type");
    if (partType === "thinking" || partType === "redacted_thinking") continue;
    if (partType === "tool_use" || partType === "tool_call") {
      const name = stringField(item, "name") ?? "tool";
      return clip(`${cli}  ${name}${toolTarget(item)}`);
    }
    const text = stringField(item, "text");
    if (text) return clip(`${cli}  ${firstLine(text)}`);
  }
  return undefined;
}

function toolName(event: Record<string, unknown>): string | undefined {
  return (
    stringField(event, "tool") ??
    stringField(event, "tool_name") ??
    stringField(event, "name") ??
    (event.tool && typeof event.tool === "object"
      ? stringField(event.tool as Record<string, unknown>, "name")
      : undefined)
  );
}

function toolTarget(event: Record<string, unknown>): string {
  const input =
    event.input && typeof event.input === "object"
      ? (event.input as Record<string, unknown>)
      : event.arguments && typeof event.arguments === "object"
        ? (event.arguments as Record<string, unknown>)
        : event;
  const target =
    stringField(input, "file_path") ??
    stringField(input, "path") ??
    stringField(input, "file") ??
    stringField(input, "command") ??
    stringField(input, "pattern") ??
    stringField(input, "query");
  return target ? `  ${firstLine(target)}` : "";
}

function nestedText(event: Record<string, unknown>): string | undefined {
  if (typeof event.message === "string") return event.message;
  if (event.message && typeof event.message === "object") {
    const message = event.message as Record<string, unknown>;
    if (typeof message.text === "string") return message.text;
  }
  return undefined;
}

function stringField(value: Record<string, unknown>, key: string): string | undefined {
  const field = value[key];
  return typeof field === "string" && field.trim() ? field : undefined;
}

function firstLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function looksLikeJsonNoise(line: string): boolean {
  return /thinking_tokens|estimated_tokens|"signature":|"type":"system"/.test(line);
}

function clip(line: string): string {
  return line.length <= MAX_LINE ? line : `${line.slice(0, MAX_LINE - 1)}…`;
}
