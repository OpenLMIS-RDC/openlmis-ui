import type { TFunction } from 'i18next';

const VVM_LABELS = {
  STAGE_1: 'vvm.stage-1',
  STAGE_2: 'vvm.stage-2',
  STAGE_3: 'vvm.stage-3',
  STAGE_4: 'vvm.stage-4',
} as const;

export type VvmStage = keyof typeof VVM_LABELS;
export const VVM_STAGES = Object.keys(VVM_LABELS) as VvmStage[];

export const vvmStages = (t: TFunction) =>
  VVM_STAGES.map((value) => ({ value, label: t(VVM_LABELS[value]) }));

export const vvmItems = (t: TFunction) => [{ value: '', label: t('vvm.none') }, ...vvmStages(t)];
