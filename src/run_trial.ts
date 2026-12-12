import {
  set_trial_context,
  type StimBank,
  type TaskSettings,
  type TrialBuilder,
  type TrialSnapshot
} from "psyflow-web";

import {
  currentLength,
  mullerLyerPairStimuli,
  remainingAdjustmentTime,
  responsesBefore,
  shouldRunAdjustmentStep,
  startingLength,
  type SettingsView
} from "./utils";

function triggerMap(settings: SettingsView): Record<string, number> {
  const triggers = settings.triggers as Record<string, unknown>;
  return ((triggers?.map && typeof triggers.map === "object") ? triggers.map : triggers) as Record<string, number>;
}

export function runTrial(
  trial: TrialBuilder,
  conditionLabel: string,
  options: { settings: TaskSettings & Record<string, unknown>; stimBank: StimBank; block_idx: number }
) {
  const settings = options.settings as SettingsView;
  const { stimBank } = options;
  const triggers = triggerMap(settings);
  const keys = settings.adjustment_keys as Record<string, string>;
  const validKeys = [keys.shorten, keys.lengthen, keys.confirm];
  const start = startingLength(settings, conditionLabel);
  const reference = Number(settings.reference_length_deg);
  const maxSteps = Number(settings.max_adjustment_steps);
  const deadline = Number(settings.adjustment_deadline);

  trial.setTrialState("condition_id", conditionLabel);
  trial.setTrialState("block_idx", options.block_idx);
  trial.setTrialState("starting_length_deg", start);
  trial.setTrialState("reference_length_deg", reference);

  const fixationDuration = Number(settings.fixation_duration);
  const fixation = trial.unit("fixation").addStim(stimBank.get("fixation"));
  set_trial_context(fixation, {
    trial_id: trial.trial_id,
    phase: "fixation",
    deadline_s: fixationDuration,
    valid_keys: [],
    block_id: trial.block_id,
    condition_id: conditionLabel,
    task_factors: { condition: conditionLabel, stage: "fixation" },
    stim_id: "fixation"
  });
  fixation.show({ duration: fixationDuration, onset_trigger: triggers.fixation }).to_dict();

  const stimulusCount = mullerLyerPairStimuli(settings, start).length;
  for (let stepIndex = 0; stepIndex < maxSteps; stepIndex += 1) {
    const label = `adjustment_step_${String(stepIndex + 1).padStart(2, "0")}`;
    const vectorResolvers = Array.from({ length: stimulusCount }, (_, stimulusIndex) =>
      (snapshot: TrialSnapshot) => mullerLyerPairStimuli(
        settings,
        currentLength(settings, conditionLabel, snapshot, stepIndex)
      )[stimulusIndex]
    );
    const adjustment = trial.unit(label).addStim(
      ...vectorResolvers,
      stimBank.get("reference_label"),
      stimBank.get("comparison_label"),
      stimBank.get("adjustment_hint")
    ).when((snapshot) => shouldRunAdjustmentStep(settings, snapshot, stepIndex));
    set_trial_context(adjustment, {
      trial_id: trial.trial_id,
      phase: "adjustment",
      deadline_s: deadline,
      valid_keys: validKeys,
      block_id: trial.block_id,
      condition_id: conditionLabel,
      task_factors: { condition: conditionLabel, stage: "adjustment", step_index: stepIndex + 1 },
      stim_id: "muller_lyer_pair"
    });
    adjustment.captureResponse({
      keys: validKeys,
      duration: (snapshot) => remainingAdjustmentTime(settings, snapshot, stepIndex),
      onset_trigger: stepIndex === 0 ? triggers[`adjustment_${conditionLabel}`] : null,
      response_trigger: {
        [keys.shorten]: triggers.shorten,
        [keys.lengthen]: triggers.lengthen,
        [keys.confirm]: triggers.confirm
      },
      timeout_trigger: triggers.adjustment_timeout,
      terminate_on_response: true
    }).to_dict();
  }

  const itiDuration = Number(settings.iti_duration);
  const iti = trial.unit("iti").addStim(stimBank.get("blank"));
  set_trial_context(iti, {
    trial_id: trial.trial_id,
    phase: "iti",
    deadline_s: itiDuration,
    valid_keys: [],
    block_id: trial.block_id,
    condition_id: conditionLabel,
    task_factors: { condition: conditionLabel, stage: "iti" },
    stim_id: "blank"
  });
  iti.show({ duration: itiDuration, onset_trigger: triggers.iti }).to_dict();

  trial.finalize((snapshot, _runtime, helpers) => {
    const responses = responsesBefore(snapshot, maxSteps);
    const confirmed = responses.includes(keys.confirm);
    const adjusted = currentLength(settings, conditionLabel, snapshot, maxSteps);
    const responseTimes = Array.from({ length: maxSteps }, (_, index) => {
      const value = snapshot.units[`adjustment_step_${String(index + 1).padStart(2, "0")}`]?.rt;
      return typeof value === "number" && Number.isFinite(value) ? value : 0;
    });
    const adjustmentCount = responses.filter((key) => key === keys.shorten || key === keys.lengthen).length;
    const illusion = reference - adjusted;
    const stepLimit = !confirmed && adjustmentCount === maxSteps && remainingAdjustmentTime(settings, snapshot, maxSteps) > 0;
    helpers.setTrialState("adjusted_length_deg", confirmed ? adjusted : null);
    helpers.setTrialState("adjustment_rt", confirmed ? responseTimes.reduce((sum, value) => sum + value, 0) : null);
    helpers.setTrialState("adjustment_count", adjustmentCount);
    helpers.setTrialState("confirmed", confirmed);
    helpers.setTrialState("timed_out", !confirmed && !stepLimit);
    helpers.setTrialState("trial_illusion_deg", confirmed ? illusion : null);
    helpers.setTrialState("trial_illusion_pct", confirmed ? 100 * illusion / reference : null);
    helpers.setTrialState("outcome", confirmed ? "confirmed" : stepLimit ? "step_limit" : "timeout");
  });
  return trial;
}

export { runTrial as run_trial };
export default runTrial;

