/**
 * LRgetBD Pro — Batch Rename & Cadastral Normalization Service
 * Formats, cleans, and restructures cadastral filenames according to
 * official Bangladesh DLRS & Land Ministry standards.
 */

import { QueueTask, SurveyType } from '../types/land';
import { sanitizeCadastralString } from '../data/geoHierarchy';

export interface RenameRuleConfig {
  includeDistrict: boolean;
  includeUpazila: boolean;
  includeMouza: boolean;
  includeJl: boolean;
  includeSurvey: boolean;
  includeKhatian: boolean;
  separator: string;
}

export const DEFAULT_RENAME_RULES: RenameRuleConfig = {
  includeDistrict: true,
  includeUpazila: true,
  includeMouza: true,
  includeJl: true,
  includeSurvey: true,
  includeKhatian: true,
  separator: '_',
};

/**
 * Standardizes a cadastral document filename following official archive naming conventions.
 */
export function generateStandardCadastralFilename(
  task: Partial<QueueTask>,
  config: RenameRuleConfig = DEFAULT_RENAME_RULES,
  extension = 'pdf'
): string {
  const parts: string[] = [];

  if (config.includeDistrict && task.district) {
    parts.push(sanitizeCadastralString(task.district));
  }
  if (config.includeUpazila && task.upazila) {
    parts.push(sanitizeCadastralString(task.upazila));
  }
  if (config.includeMouza && task.mouzaName) {
    parts.push(sanitizeCadastralString(task.mouzaName));
  }
  if (config.includeJl && task.jlNo) {
    parts.push(`JL${sanitizeCadastralString(task.jlNo)}`);
  }
  if (config.includeSurvey && task.surveyType) {
    parts.push(sanitizeCadastralString(task.surveyType));
  }
  if (config.includeKhatian && task.khatianNo) {
    parts.push(`Kh${sanitizeCadastralString(task.khatianNo)}`);
  }
  if (task.endpointType) {
    parts.push(sanitizeCadastralString(task.endpointType));
  }

  const base = parts.filter(Boolean).join(config.separator);
  return `${base || 'Cadastral_Document'}.${extension}`;
}

/**
 * Performs dry-run batch renaming preview over a set of tasks.
 */
export function previewBatchRenaming(
  tasks: QueueTask[],
  config: RenameRuleConfig = DEFAULT_RENAME_RULES
): Array<{ taskId: string; currentName: string; proposedName: string }> {
  return tasks.map((t) => ({
    taskId: t.id,
    currentName: `${t.district}_${t.mouzaName}_${t.id}.${t.detectedExtension || 'pdf'}`,
    proposedName: generateStandardCadastralFilename(t, config, t.detectedExtension || 'pdf'),
  }));
}
