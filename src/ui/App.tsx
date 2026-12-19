import React, { useEffect, useState } from "react";
import { Box, Text, useApp, useInput } from "ink";
import type { UiState } from "./types.js";
import { formatDuration } from "../util/duration.js";
import type { FindingCounts, Severity } from "../types.js";
import { APP_AUTHOR, APP_LICENSE, APP_NAME, APP_REPO_LABEL } from "./banner.js";
import { VERSION } from "../version.js";

export function App({
  state,
  handoffPath,
  onQuit,
}: {
  state: UiState;
  handoffPath: string;
  onQuit: () => void;
}) {
  const { exit } = useApp();
  const [showMore, setShowMore] = useState(false);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useInput((input) => {
    if (input === "q") {
      onQuit();
      exit();
    }
    if (input === "l") setShowMore((value) => !value);
    if (input === "h") setShowMore(false);
  });

  const elapsed = formatDuration(now - state.startedAt);
  const worker = workerLabel(state);
  const recent = showMore ? state.activity.slice(-16) : state.activity.slice(-5);
  const visibleFindings = state.findings.slice(0, 4);
  const extra = state.findings.length - visibleFindings.length;

  return (
    <Box flexDirection="column">
      <Text>
        <Text color="cyan" bold>
          {APP_NAME}
        </Text>
        <Text dimColor>  ·  </Text>
        <Text color="green">v{VERSION}</Text>
        <Text dimColor>  ·  </Text>
        <Text color="yellow">{APP_LICENSE}</Text>
        <Text dimColor>  ·  </Text>
        <Text color="magenta">{APP_AUTHOR}</Text>
        <Text dimColor>  ·  </Text>
        <Text color="blue">{APP_REPO_LABEL}</Text>
      </Text>
      <Text>
        {state.project}
        {"   "}
        <Text color="blue">{state.branch || "no branch"}</Text>
        {"   "}
        <Text dimColor>{elapsed}</Text>
      </Text>
      <Text> </Text>
      <Text>
        <Text dimColor>NOW</Text>
        {"   "}
        <Text color={worker.color} bold>
          {worker.role}
        </Text>
        {worker.detail ? `   ${worker.detail}` : ""}
      </Text>
      <Text>
        iteration {state.iteration} / {state.maxIterations}
        {"    "}
        phase <Text color="yellow">{state.phase}</Text>
        {"    "}
        status <Text color={statusColor(state.status)}>{state.status}</Text>
      </Text>
      <Text>
        <Text color="cyan">developer</Text>  {state.developer}
        {state.session ? <Text dimColor>{`   session ${state.session}`}</Text> : null}
      </Text>
      <Text>
        <Text color="magenta">reviewer</Text>   {state.reviewer}
      </Text>
      <Text> </Text>
      <Text bold>findings</Text>
      {state.counts ? (
        <>
          <CountLine label="remaining" counts={state.counts} />
          <CountLine label="resolved" counts={state.resolved} tone="green" />
          <CountLine label="opened" counts={state.opened} />
        </>
      ) : (
        <Text dimColor>  waiting for the first review</Text>
      )}
      {visibleFindings.map((finding) => (
        <Text key={`${finding.severity}-${finding.id ?? finding.title}`}>
          {"  "}
          <Text color={severityColor(finding.severity)} bold>
            {finding.severity}
          </Text>
          {`  ${finding.title}`}
          {finding.where ? <Text dimColor>{`   ${finding.where}`}</Text> : null}
        </Text>
      ))}
      {extra > 0 ? <Text dimColor>  +{extra} more</Text> : null}
      <Text> </Text>
      <Text bold>recent</Text>
      {recent.length === 0 ? (
        <Text dimColor>  waiting for {worker.role.toLowerCase()} output</Text>
      ) : null}
      {recent.map((line, index) => (
        <Text key={`${index}-${line.slice(0, 24)}`} wrap="truncate">
          {"  "}
          {line}
        </Text>
      ))}
      {state.message ? (
        <Text color={state.phase === "failed" ? "red" : undefined}>{state.message}</Text>
      ) : null}
      <Text> </Text>
      <Text dimColor>q quit   l more   h handoff   {handoffPath}</Text>
    </Box>
  );
}

function CountLine({
  label,
  counts,
  tone,
}: {
  label: string;
  counts: FindingCounts;
  tone?: "green";
}) {
  return (
    <Text>
      {"  "}
      {label.padEnd(10)}
      <Text color={tone ?? "red"}>P0 {counts.P0}</Text>
      {"    "}
      <Text color={tone ?? "yellow"}>P1 {counts.P1}</Text>
      {"    "}
      <Text color={tone ?? "blue"}>P2 {counts.P2}</Text>
    </Text>
  );
}

function workerLabel(state: UiState): { role: string; detail: string; color: string } {
  if (state.phase === "done") return { role: "DONE", detail: "loop finished", color: "green" };
  if (state.phase === "failed") {
    return { role: "FAILED", detail: state.message ?? "run stopped", color: "red" };
  }
  if (state.phase === "validate") {
    return { role: "VALIDATING", detail: state.activeRole ?? "", color: "yellow" };
  }
  if (state.activeRole === "developer") {
    return { role: "DEVELOPER", detail: state.developer, color: "cyan" };
  }
  if (state.activeRole === "reviewer") {
    return { role: "REVIEWER", detail: state.reviewer, color: "magenta" };
  }
  return { role: "STARTING", detail: "", color: "white" };
}

function severityColor(severity: Severity): string {
  if (severity === "P0") return "red";
  if (severity === "P1") return "yellow";
  return "blue";
}

function statusColor(status: string): string {
  if (status === "done") return "green";
  if (status === "failed" || status === "blocked") return "red";
  if (status === "awaiting_fix") return "yellow";
  if (status === "awaiting_review") return "magenta";
  return "white";
}
