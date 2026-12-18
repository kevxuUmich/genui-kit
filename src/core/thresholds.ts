import type { Decision, GenuiConfig, Thresholds } from "./types";

export const DEFAULT_THRESHOLDS: Thresholds = {
  inputBelow: 0.4,
  commitAt: 0.7,
  chooseGap: 0.15,
  chooseFloor: 0.25,
  challengerOverride: 0.85,
  challengerWins: 2,
  dropBelow: 0.3,
  forcedChangeRatio: 0.3,
};

function setFor(config: GenuiConfig, decision: Decision): { set: Partial<Thresholds> | undefined; calibrated: boolean } {
  const sets = config.thresholds;
  if (decision.source === "offline") return { set: sets?.offline, calibrated: sets?.offline !== undefined };
  const models = sets?.models;
  const own = models && decision.model !== null && Object.hasOwn(models, decision.model) ? models[decision.model] : undefined;
  return own ? { set: own, calibrated: true } : { set: sets?.model, calibrated: false };
}

export function thresholdsFor(config: GenuiConfig, decision: Decision): Thresholds & { calibrated: boolean } {
  const { set, calibrated } = setFor(config, decision);
  const actionCommitAt = config.actions[decision.action]?.commitAt;
  return {
    ...DEFAULT_THRESHOLDS,
    ...set,
    ...(actionCommitAt === undefined ? {} : { commitAt: actionCommitAt }),
    calibrated,
  };
}
