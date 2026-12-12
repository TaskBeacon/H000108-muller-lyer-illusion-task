import { describe, expect, it } from "vitest";
import type { TrialSnapshot } from "psyflow-web";

import {
  currentLength,
  mullerLyerPairStimuli,
  shouldRunAdjustmentStep,
  summarizeTrials,
  type SettingsView
} from "../src/utils";

const settings = {
  starting_lengths: { start_short: 6, start_long: 10 },
  adjustment_keys: { shorten: "left", lengthen: "right", confirm: "space" },
  adjustment_step_deg: 0.1,
  comparison_min_deg: 4,
  comparison_max_deg: 12,
  adjustment_deadline: 15,
  reference_length_deg: 8,
  figure: {
    fin_length_deg: 2,
    fin_angle_deg: 30,
    reference_pos: [-6, 0.5],
    comparison_pos: [6, 0.5],
    line_color: "white",
    web_line_thickness_deg: 0.1
  }
} as unknown as SettingsView;

function snapshot(responses: Array<string | null>): TrialSnapshot {
  return {
    trial_id: 1,
    block_id: "block_1",
    trial_index: 0,
    condition: "start_short",
    trial_state: {},
    units: Object.fromEntries(responses.map((response, index) => [
      `adjustment_step_${String(index + 1).padStart(2, "0")}`,
      { response, close_time: response === null ? 15 : 0.2 }
    ]))
  };
}

describe("Muller-Lyer web alignment helpers", () => {
  it("updates length bidirectionally and stops after confirmation", () => {
    const state = snapshot(["right", "right", "left", "space"]);
    expect(currentLength(settings, "start_short", state, 4)).toBeCloseTo(6.1);
    expect(shouldRunAdjustmentStep(settings, state, 4)).toBe(false);
  });

  it("builds two complete five-line vector figures", () => {
    const stimuli = mullerLyerPairStimuli(settings, 6.9);
    expect(stimuli).toHaveLength(10);
    expect(stimuli.every((stimulus) => stimulus.type === "rect")).toBe(true);
    expect(Number(stimuli[1].pos?.[0])).toBeLessThan(-10);
    expect(Number(stimuli[3].pos?.[0])).toBeGreaterThan(-2);
    expect(Number(stimuli[6].pos?.[0])).toBeGreaterThan(2.55);
    expect(Number(stimuli[8].pos?.[0])).toBeLessThan(9.45);
  });

  it("matches canonical PSE, sample DL, and illusion formulas", () => {
    const summary = summarizeTrials([
      { confirmed: true, adjusted_length_deg: 6.8 },
      { confirmed: true, adjusted_length_deg: 7.0 },
      { confirmed: false, adjusted_length_deg: 10 },
      { confirmed: true, adjusted_length_deg: NaN }
    ] as any, 8);
    expect(summary.pse_deg).toBeCloseTo(6.9);
    expect(summary.dl_deg).toBeCloseTo(Math.sqrt(0.02));
    expect(summary.illusion_deg).toBeCloseTo(1.1);
    expect(summary.illusion_pct).toBeCloseTo(13.75);
  });

  it("reverses immediately after repeated presses at either limit", () => {
    const low = snapshot([...Array(23).fill("left"), "right", "space"]);
    const high = snapshot([...Array(23).fill("right"), "left", "space"]);
    expect(currentLength(settings, "start_short", low, 25)).toBe(4.1);
    expect(currentLength(settings, "start_long", high, 25)).toBe(11.9);
  });

  it("stops on timeout and leaves insufficient estimates missing", () => {
    expect(shouldRunAdjustmentStep(settings, snapshot(["left", null]), 2)).toBe(false);
    expect(summarizeTrials([], 8).illusion_pct).toBeNull();
    expect(summarizeTrials([{ confirmed: true, adjusted_length_deg: 6 }] as any, 8).dl_deg).toBeNull();
  });
});
