import React, { useEffect, useState } from "react";
import { Box, Text, useApp, useInput } from "ink";
import type { UiState } from "./types.js";
import { formatDuration } from "../util/duration.js";
import type { FindingCounts } from "../types.js";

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
        reviewbaton   {state.project}   {state.branch || "no branch"}   {elapsed}
      </Text>
      <Text> </Text>
      <Text>
        NOW   <Text bold>{worker.role}</Text>
        {worker.detail ? `   ${worker.detail}` : ""}
      </Text>
      <Text>
        iteration {state.iteration} / {state.maxIterations}
        {"    "}
        phase {state.phase}
        {"    "}
        status {state.status}
      </Text>
      <Text>developer  {state.developer}{state.session ? `   session ${state.session}` : ""}</Text>
      <Text>reviewer   {state.reviewer}</Text>
      <Text> </Text>
      <Text>findings</Text>
      {state.counts ? (
        <>
          <Text>  remaining   {formatCounts(state.counts)}</Text>
          <Text>  resolved    {formatCounts(state.resolved)}</Text>
          <Text>  opened      {formatCounts(state.opened)}</Text>
        </>
      ) : (
        <Text>  waiting for the first review</Text>
      )}
      {visibleFindings.map((finding) => (
        <Text key={`${finding.severity}-${finding.id ?? finding.title}`}>
          {"  "}
          {finding.severity}  {finding.title}
          {finding.where ? `   ${finding.where}` : ""}
        </Text>
      ))}
      {extra > 0 ? <Text>  +{extra} more</Text> : null}
      <Text> </Text>
      <Text>recent</Text>
      {recent.length === 0 ? <Text>  waiting for {worker.role.toLowerCase()} output</Text> : null}
      {recent.map((line, index) => (
        <Text key={`${index}-${line.slice(0, 24)}`} wrap="truncate">
          {"  "}
          {line}
        </Text>
      ))}
      {state.message ? <Text>{state.message}</Text> : null}
      <Text> </Text>
      <Text>q quit   l more   h handoff   {handoffPath}</Text>
    </Box>
  );
}

function workerLabel(state: UiState): { role: string; detail: string } {
  if (state.phase === "done") return { role: "DONE", detail: "loop finished" };
  if (state.phase === "failed") return { role: "FAILED", detail: state.message ?? "run stopped" };
  if (state.phase === "validate") {
    return { role: "VALIDATING", detail: state.activeRole ?? "" };
  }
  if (state.activeRole === "developer") {
    return { role: "DEVELOPER", detail: state.developer };
  }
  if (state.activeRole === "reviewer") {
    return { role: "REVIEWER", detail: state.reviewer };
  }
  return { role: "STARTING", detail: "" };
}

function formatCounts(counts: FindingCounts): string {
  return `P0 ${counts.P0}    P1 ${counts.P1}    P2 ${counts.P2}`;
}
