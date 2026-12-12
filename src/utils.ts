import type { ReducedTrialRow, StimSpec, TaskSettings, TrialSnapshot } from "psyflow-web";

export type SettingsView = TaskSettings & Record<string, unknown>;
export type ConditionId = "start_short" | "start_long";

export function clampLength(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function responseAt(snapshot: TrialSnapshot, index: number): string | null {
  const value = snapshot.units[`adjustment_step_${String(index + 1).padStart(2, "0")}`]?.response;
  return typeof value === "string" && value.length > 0 ? value : null;
}

function closeTimeAt(snapshot: TrialSnapshot, index: number): number {
  const value = snapshot.units[`adjustment_step_${String(index + 1).padStart(2, "0")}`]?.close_time;
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

export function startingLength(settings: SettingsView, condition: string): number {
  const starts = settings.starting_lengths as Record<string, unknown>;
  const value = Number(starts[condition]);
  if (!Number.isFinite(value)) throw new Error(`Unsupported Muller-Lyer condition: ${condition}`);
  return value;
}

export function responsesBefore(snapshot: TrialSnapshot, beforeStep: number): string[] {
  return Array.from({ length: beforeStep }, (_, index) => responseAt(snapshot, index)).filter(
    (value): value is string => value !== null
  );
}

export function currentLength(
  settings: SettingsView,
  condition: string,
  snapshot: TrialSnapshot,
  beforeStep: number
): number {
  const keys = settings.adjustment_keys as Record<string, string>;
  const step = Number(settings.adjustment_step_deg);
  let length = startingLength(settings, condition);
  for (const key of responsesBefore(snapshot, beforeStep)) {
    if (key !== keys.lengthen && key !== keys.shorten) break;
    const next = length + (key === keys.lengthen ? step : -step);
    length = clampLength(Number(next.toFixed(10)), Number(settings.comparison_min_deg), Number(settings.comparison_max_deg));
  }
  return length;
}

export function remainingAdjustmentTime(
  settings: SettingsView,
  snapshot: TrialSnapshot,
  beforeStep: number
): number {
  const elapsed = Array.from({ length: beforeStep }, (_, index) => closeTimeAt(snapshot, index)).reduce(
    (sum, value) => sum + value,
    0
  );
  return Math.max(0, Number(settings.adjustment_deadline) - elapsed);
}

export function shouldRunAdjustmentStep(
  settings: SettingsView,
  snapshot: TrialSnapshot,
  stepIndex: number
): boolean {
  const keys = settings.adjustment_keys as Record<string, string>;
  const prior = responsesBefore(snapshot, stepIndex);
  if (prior.includes(keys.confirm)) return false;
  if (stepIndex > 0) {
    const previous = responseAt(snapshot, stepIndex - 1);
    if (previous !== keys.shorten && previous !== keys.lengthen) return false;
  }
  return remainingAdjustmentTime(settings, snapshot, stepIndex) > 0;
}

function lineRect(
  width: number,
  thickness: number,
  pos: [number, number],
  orientation: number,
  color: string
): StimSpec {
  return {
    type: "rect",
    width,
    height: thickness,
    pos,
    ori: orientation,
    units: "deg",
    fillColor: color,
    lineColor: color,
    lineWidth: 0
  };
}

function figureStimuli(
  center: [number, number],
  shaftLength: number,
  finLength: number,
  finAngle: number,
  thickness: number,
  color: string,
  inward: boolean
): StimSpec[] {
  const [cx, cy] = center;
  const half = shaftLength / 2;
  const endpoints: Array<[number, number, number[]]> = inward
    ? [[cx - half, cy, [180 - finAngle, 180 + finAngle]], [cx + half, cy, [finAngle, -finAngle]]]
    : [[cx - half, cy, [finAngle, -finAngle]], [cx + half, cy, [180 - finAngle, 180 + finAngle]]];
  const fins = endpoints.flatMap(([x, y, angles]) => angles.map((angle) => {
    const radians = angle * Math.PI / 180;
    const midpoint: [number, number] = [x + Math.cos(radians) * finLength / 2, y + Math.sin(radians) * finLength / 2];
    return lineRect(finLength, thickness, midpoint, -angle, color);
  }));
  return [lineRect(shaftLength, thickness, [cx, cy], 0, color), ...fins];
}

export function mullerLyerPairStimuli(settings: SettingsView, comparisonLength: number): StimSpec[] {
  const figure = settings.figure as Record<string, unknown>;
  const referencePos = (figure.reference_pos as number[]).map(Number) as [number, number];
  const comparisonPos = (figure.comparison_pos as number[]).map(Number) as [number, number];
  const finLength = Number(figure.fin_length_deg);
  const finAngle = Number(figure.fin_angle_deg);
  const thickness = Number(figure.web_line_thickness_deg);
  const color = String(figure.line_color);
  return [
    ...figureStimuli(referencePos, Number(settings.reference_length_deg), finLength, finAngle, thickness, color, true),
    ...figureStimuli(comparisonPos, comparisonLength, finLength, finAngle, thickness, color, false)
  ];
}

export function summarizeTrials(rows: ReducedTrialRow[], referenceLength: number) {
  const values = rows
    .filter((row) => row.confirmed === true)
    .map((row) => row.adjusted_length_deg)
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  const pse = values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
  const dl = values.length > 1 && pse !== null
    ? Math.sqrt(values.reduce((sum, value) => sum + (value - pse) ** 2, 0) / (values.length - 1))
    : null;
  const illusion = pse === null ? null : referenceLength - pse;
  return {
    total_trials: rows.length,
    completed_trials: values.length,
    pse_deg: pse,
    dl_deg: dl,
    illusion_deg: illusion,
    illusion_pct: illusion === null ? null : 100 * illusion / referenceLength
  };
}

export function formatMetric(value: number | null, suffix = ""): string {
  return value === null ? "--" : `${value.toFixed(2)}${suffix}`;
}
