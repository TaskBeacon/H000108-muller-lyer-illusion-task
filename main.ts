import {
  BlockUnit,
  StimBank,
  SubInfo,
  TaskSettings,
  TrialBuilder,
  mountTaskApp,
  next_trial_id,
  parsePsyflowConfig,
  reset_trial_counter,
  set_trial_context,
  type CompiledTrial,
  type ReducedTrialRow
} from "psyflow-web";

import { runTrial } from "./src/run_trial";
import { formatMetric, summarizeTrials, type SettingsView } from "./src/utils";

const TASK_ID = "H000108-muller-lyer-illusion-task";

async function loadConfig() {
  const response = await fetch(new URL("./config/config.yaml", import.meta.url));
  if (!response.ok) throw new Error(`Failed to load config: ${response.status} ${response.statusText}`);
  return parsePsyflowConfig(await response.text(), import.meta.url);
}

function triggerMap(settings: SettingsView): Record<string, number> {
  const triggers = settings.triggers as Record<string, unknown>;
  return ((triggers?.map && typeof triggers.map === "object") ? triggers.map : triggers) as Record<string, number>;
}

function excludedTrial(id: string, trialIndex: number): TrialBuilder {
  return new TrialBuilder({ trial_id: id, block_id: id, trial_index: trialIndex, condition: id }).excludeFromReduced();
}

function waitScreen(
  stimBank: StimBank,
  id: string,
  stimId: string,
  trialIndex: number,
  values?: (rows: ReducedTrialRow[]) => Record<string, unknown>
): CompiledTrial {
  const trial = excludedTrial(id, trialIndex);
  const stimulus = values
    ? (_snapshot: unknown, runtime: { getReducedRows(): ReducedTrialRow[] }) => stimBank.get_and_format(stimId, values(runtime.getReducedRows()))
    : stimBank.get(stimId);
  const unit = trial.unit(id).addStim(stimulus as any);
  set_trial_context(unit, {
    trial_id: id,
    phase: id,
    deadline_s: null,
    valid_keys: ["space"],
    block_id: id,
    condition_id: id,
    task_factors: { stage: id },
    stim_id: stimId
  });
  unit.waitAndContinue({ keys: ["space"] });
  return trial.build();
}

function signalStage(stimBank: StimBank, id: string, trigger: number, trialIndex: number): CompiledTrial {
  const trial = excludedTrial(id, trialIndex);
  const unit = trial.unit(id).addStim(stimBank.get("blank"));
  set_trial_context(unit, {
    trial_id: id,
    phase: id.replace(/_\d+$/, ""),
    deadline_s: 0.001,
    valid_keys: [],
    block_id: id,
    condition_id: id,
    task_factors: { stage: id },
    stim_id: "blank"
  });
  unit.show({ duration: 0.001, onset_trigger: trigger });
  return trial.build();
}

export function buildTrials(settings: SettingsView, stimBank: StimBank, demo = false): CompiledTrial[] {
  reset_trial_counter();
  const triggers = triggerMap(settings);
  const trials: CompiledTrial[] = [
    signalStage(stimBank, "experiment_start", triggers.experiment_start, -2),
    waitScreen(stimBank, "instruction", demo ? "demo_instruction" : "instruction", -1)
  ];
  let globalIndex = 0;
  for (let blockIndex = 0; blockIndex < Number(settings.total_blocks); blockIndex += 1) {
    const blockId = `block_${blockIndex + 1}`;
    const block = new BlockUnit({
      block_id: blockId,
      block_idx: blockIndex,
      settings,
      n_trials: demo ? settings.conditions.length : Number(settings.trial_per_block)
    }).generate_conditions({ weights: settings.resolve_condition_weights() });
    trials.push(signalStage(stimBank, `${blockId}_start`, triggers.block_start, globalIndex++));
    block.conditions.forEach((conditionLabel) => {
      const trial = new TrialBuilder({
        trial_id: next_trial_id(),
        block_id: blockId,
        trial_index: globalIndex++,
        condition: conditionLabel
      });
      trial.setTrialState("subject_id", String(settings.subject_id));
      trial.setTrialState("run_mode", demo ? "demo" : "human");
      trial.setTrialState("synthetic_fixture", demo);
      trial.setTrialState("schedule_seed", block.seed);
      runTrial(trial, conditionLabel, { settings, stimBank, block_idx: blockIndex });
      trials.push(trial.build());
    });
    trials.push(signalStage(stimBank, `${blockId}_end`, triggers.block_end, globalIndex++));
  }
  trials.push(
    waitScreen(stimBank, "good_bye", demo ? "demo_good_bye" : "good_bye", globalIndex++, (rows) => {
      const summary = summarizeTrials(rows, Number(settings.reference_length_deg));
      return {
        completed: summary.completed_trials,
        total: summary.total_trials,
        pse: formatMetric(summary.pse_deg, " deg"),
        dl: formatMetric(summary.dl_deg, " deg"),
        illusion: formatMetric(summary.illusion_deg, " deg"),
        illusion_pct: formatMetric(summary.illusion_pct, "%")
      };
    }),
    signalStage(stimBank, "experiment_end", triggers.experiment_end, globalIndex++)
  );
  return trials;
}

export async function main(root: HTMLElement) {
  const parsed = await loadConfig();
  const settings = TaskSettings.from_dict(parsed.task_config) as SettingsView;
  settings.triggers = parsed.trigger_config;
  const stimBank = new StimBank(parsed.stim_config);
  return mountTaskApp({
    root,
    task_id: TASK_ID,
    task_name: "Muller-Lyer Illusion Task",
    task_description: "Browser companion for canonical T000108, preserving the 20-trial bidirectional adjustment protocol, inward/outward fin geometry, PSE, DL, and illusion magnitude.",
    settings,
    subInfo: new SubInfo(parsed.subform_config),
    stimBank,
    buildTrials: (subject) => buildTrials(settings, stimBank, subject.preview_mode === "demo")
  });
}

export default main;

