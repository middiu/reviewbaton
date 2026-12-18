import React, { useEffect, useState } from "react";
import { Box, Text, useApp, useInput } from "ink";
import type { UiState } from "./types.js";
import { formatDuration } from "../util/duration.js";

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
  const [showLog, setShowLog] = useState(false);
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
    if (input === "l") setShowLog((value) => !value);
    if (input === "h") {
      // Path stays visible in the footer; toggling log is the other view.
      setShowLog(false);
    }
  });

  const elapsed = formatDuration(now - state.startedAt);
  const counts = state.unparsed || !state.counts ? "unparsed review" : `P0 ${state.counts.P0}   P1 ${state.counts.P1}   P2 ${state.counts.P2}`;
  const visibleFindings = state.findings.slice(0, 5);
  const extra = state.findings.length - visibleFindings.length;
  const activity = showLog ? state.activity : state.activity.slice(-8);

  return (
    <Box flexDirection="column">
      <Text>
        reviewbaton   {state.project}   {state.branch}   {elapsed}
      </Text>
      <Text>developer  {state.developer}{state.session ? `   session ${state.session}` : ""}</Text>
      <Text>reviewer   {state.reviewer}</Text>
      <Text> </Text>
      <Text>
        iteration {state.iteration} / {state.maxIterations}     phase {state.phase.toUpperCase()}     status {state.status}
      </Text>
      {state.timeoutRemainingMs !== undefined ? (
        <Text>timeout remaining {formatDuration(state.timeoutRemainingMs)}</Text>
      ) : null}
      <Text> </Text>
      <Text>findings  {counts}</Text>
      {visibleFindings.map((finding) => (
        <Text key={`${finding.severity}-${finding.id ?? finding.title}`}>
          {finding.severity}  {finding.title}
          {finding.where ? `   ${finding.where}` : ""}
        </Text>
      ))}
      {extra > 0 ? <Text>+{extra} more</Text> : null}
      <Text> </Text>
      <Text>activity</Text>
      {activity.map((line, index) => (
        <Text key={`${index}-${line.slice(0, 24)}`}>  {line}</Text>
      ))}
      {state.message ? <Text>{state.message}</Text> : null}
      <Text> </Text>
      <Text>q quit   l log   h handoff   {handoffPath}</Text>
    </Box>
  );
}
