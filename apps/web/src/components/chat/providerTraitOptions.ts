import {
  type ProviderKind,
  type ProviderOptionDescriptor,
  type ProviderOptionSelection,
  type ServerProviderModel,
} from "@t3tools/contracts";
import {
  applyClaudePromptEffortPrefix,
  buildProviderOptionSelectionsFromDescriptors,
  getProviderOptionCurrentLabel,
  getProviderOptionCurrentValue,
  getProviderOptionDescriptors,
  isClaudeUltrathinkPrompt,
} from "@t3tools/shared/model";

import { getProviderModelCapabilities } from "../../providerModels";

export type ProviderOptions = ReadonlyArray<ProviderOptionSelection>;

export const ULTRATHINK_PROMPT_PREFIX = "Ultrathink:\n";

export type SelectProviderOptionDescriptor = Extract<ProviderOptionDescriptor, { type: "select" }>;
export type BooleanProviderOptionDescriptor = Extract<
  ProviderOptionDescriptor,
  { type: "boolean" }
>;

export type EmbeddedModelOptionDescriptor =
  | {
      kind: "select";
      descriptor: SelectProviderOptionDescriptor;
      allDescriptors: ReadonlyArray<ProviderOptionDescriptor>;
      currentValue: string | null;
      ultrathinkPromptControlled: boolean;
      ultrathinkInBodyText: boolean;
    }
  | {
      kind: "boolean";
      descriptor: BooleanProviderOptionDescriptor;
      allDescriptors: ReadonlyArray<ProviderOptionDescriptor>;
      currentValue: boolean;
    };

export function replaceDescriptorCurrentValue(
  descriptors: ReadonlyArray<ProviderOptionDescriptor>,
  descriptorId: string,
  currentValue: string | boolean | undefined,
): ReadonlyArray<ProviderOptionDescriptor> {
  return descriptors.map((descriptor) =>
    descriptor.id !== descriptorId
      ? descriptor
      : descriptor.type === "boolean"
        ? {
            ...descriptor,
            ...(typeof currentValue === "boolean" ? { currentValue } : {}),
          }
        : {
            ...descriptor,
            ...(typeof currentValue === "string" ? { currentValue } : {}),
          },
  );
}

export function getDescriptorStringValue(descriptor: SelectProviderOptionDescriptor | null) {
  if (!descriptor) {
    return null;
  }
  const value = getProviderOptionCurrentValue(descriptor);
  return typeof value === "string" ? value : null;
}

function descriptorVisible(
  descriptor: ProviderOptionDescriptor,
  hiddenDescriptorIds: ReadonlySet<string>,
) {
  return !hiddenDescriptorIds.has(descriptor.id);
}

export function getSelectedTraits(input: {
  provider: ProviderKind;
  models: ReadonlyArray<ServerProviderModel>;
  model: string | null | undefined;
  prompt: string;
  modelOptions: ProviderOptions | null | undefined;
  allowPromptInjectedEffort?: boolean;
  hiddenDescriptorIds?: ReadonlySet<string>;
}) {
  const caps = getProviderModelCapabilities(input.models, input.model, input.provider);
  const allDescriptors = getProviderOptionDescriptors({
    caps,
    selections: input.modelOptions,
  });
  const hiddenDescriptorIds = input.hiddenDescriptorIds ?? new Set<string>();
  const descriptors = allDescriptors.filter((descriptor) =>
    descriptorVisible(descriptor, hiddenDescriptorIds),
  );
  const allSelectDescriptors = allDescriptors.filter(
    (descriptor): descriptor is SelectProviderOptionDescriptor => descriptor.type === "select",
  );
  const allBooleanDescriptors = allDescriptors.filter(
    (descriptor): descriptor is BooleanProviderOptionDescriptor => descriptor.type === "boolean",
  );
  const selectDescriptors = descriptors.filter(
    (descriptor): descriptor is SelectProviderOptionDescriptor => descriptor.type === "select",
  );
  const booleanDescriptors = descriptors.filter(
    (descriptor): descriptor is BooleanProviderOptionDescriptor => descriptor.type === "boolean",
  );
  const primarySelectDescriptor = allSelectDescriptors[0] ?? null;
  const contextWindowDescriptor =
    selectDescriptors.find((descriptor) => descriptor.id === "contextWindow") ?? null;
  const agentDescriptor =
    selectDescriptors.find((descriptor) => descriptor.id === "agent") ?? null;
  const fastModeDescriptor =
    booleanDescriptors.find((descriptor) => descriptor.id === "fastMode") ?? null;
  const thinkingDescriptor =
    booleanDescriptors.find((descriptor) => descriptor.id === "thinking") ?? null;

  const ultrathinkPromptControlled =
    (input.allowPromptInjectedEffort ?? true) &&
    (primarySelectDescriptor?.promptInjectedValues?.length ?? 0) > 0 &&
    isClaudeUltrathinkPrompt(input.prompt);

  const ultrathinkInBodyText =
    ultrathinkPromptControlled &&
    isClaudeUltrathinkPrompt(input.prompt.replace(/^Ultrathink:\s*/i, ""));
  const effort =
    (ultrathinkPromptControlled
      ? "ultrathink"
      : getDescriptorStringValue(primarySelectDescriptor)) ?? null;
  const thinkingEnabled =
    typeof thinkingDescriptor?.currentValue === "boolean" ? thinkingDescriptor.currentValue : null;
  const fastModeEnabled =
    typeof fastModeDescriptor?.currentValue === "boolean" ? fastModeDescriptor.currentValue : false;
  const contextWindow = getDescriptorStringValue(contextWindowDescriptor);
  const selectedAgent = getDescriptorStringValue(agentDescriptor);
  const selectedAgentLabel = agentDescriptor
    ? getProviderOptionCurrentLabel(agentDescriptor)
    : null;

  return {
    caps,
    allDescriptors,
    descriptors,
    allSelectDescriptors,
    allBooleanDescriptors,
    selectDescriptors,
    booleanDescriptors,
    primarySelectDescriptor,
    contextWindowDescriptor,
    agentDescriptor,
    fastModeDescriptor,
    thinkingDescriptor,
    effort,
    thinkingEnabled,
    fastModeEnabled,
    contextWindow,
    ultrathinkPromptControlled,
    ultrathinkInBodyText,
    selectedAgent,
    selectedAgentLabel,
  };
}

export function getTraitsSectionVisibility(input: {
  provider: ProviderKind;
  models: ReadonlyArray<ServerProviderModel>;
  model: string | null | undefined;
  prompt: string;
  modelOptions: ProviderOptions | null | undefined;
  allowPromptInjectedEffort?: boolean;
  hiddenDescriptorIds?: ReadonlySet<string>;
}) {
  const selected = getSelectedTraits(input);

  const showEffort =
    selected.primarySelectDescriptor !== null &&
    selected.selectDescriptors.some(
      (descriptor) => descriptor.id === selected.primarySelectDescriptor?.id,
    );
  const showThinking = selected.thinkingDescriptor !== null;
  const showFastMode = selected.fastModeDescriptor !== null;
  const showContextWindow = selected.contextWindowDescriptor !== null;
  const showAgent = selected.agentDescriptor !== null;

  return {
    ...selected,
    showEffort,
    showThinking,
    showFastMode,
    showContextWindow,
    showAgent,
    hasAnyControls: showEffort || showThinking || showFastMode || showContextWindow || showAgent,
  };
}

export function getEmbeddedModelOptionDescriptor(input: {
  provider: ProviderKind;
  models: ReadonlyArray<ServerProviderModel>;
  model: string | null | undefined;
  prompt: string;
  modelOptions: ProviderOptions | null | undefined;
  allowPromptInjectedEffort?: boolean;
}): EmbeddedModelOptionDescriptor | null {
  const selected = getSelectedTraits(input);
  if (selected.primarySelectDescriptor) {
    return {
      kind: "select",
      descriptor: selected.primarySelectDescriptor,
      allDescriptors: selected.allDescriptors,
      currentValue: selected.ultrathinkPromptControlled
        ? "ultrathink"
        : getDescriptorStringValue(selected.primarySelectDescriptor),
      ultrathinkPromptControlled: selected.ultrathinkPromptControlled,
      ultrathinkInBodyText: selected.ultrathinkInBodyText,
    };
  }
  if (
    selected.allDescriptors.length === 1 &&
    selected.allBooleanDescriptors[0]?.id === "thinking"
  ) {
    const descriptor = selected.allBooleanDescriptors[0];
    return {
      kind: "boolean",
      descriptor,
      allDescriptors: selected.allDescriptors,
      currentValue: descriptor.currentValue === true,
    };
  }
  return null;
}

export function getEmbeddedModelOptionDescriptorIds(input: {
  provider: ProviderKind;
  models: ReadonlyArray<ServerProviderModel>;
  model: string | null | undefined;
  prompt: string;
  modelOptions: ProviderOptions | null | undefined;
  allowPromptInjectedEffort?: boolean;
}): ReadonlySet<string> {
  const embedded = getEmbeddedModelOptionDescriptor(input);
  return embedded ? new Set([embedded.descriptor.id]) : new Set<string>();
}

export function getEmbeddedModelOptionLabel(
  embedded: EmbeddedModelOptionDescriptor | null,
): string | null {
  if (!embedded) {
    return null;
  }
  if (embedded.kind === "boolean") {
    return `${embedded.descriptor.label} ${embedded.currentValue ? "On" : "Off"}`;
  }
  if (embedded.currentValue === "ultrathink") {
    return "Ultrathink";
  }
  return getProviderOptionCurrentLabel(embedded.descriptor) ?? null;
}

export function buildProviderOptionSelectionsWithValue(
  descriptors: ReadonlyArray<ProviderOptionDescriptor>,
  descriptorId: string,
  value: string | boolean,
): ReadonlyArray<ProviderOptionSelection> | undefined {
  return buildProviderOptionSelectionsFromDescriptors(
    replaceDescriptorCurrentValue(descriptors, descriptorId, value),
  );
}

export function applyPromptInjectedSelectValue(input: {
  descriptor: SelectProviderOptionDescriptor;
  value: string;
  prompt: string;
}): string {
  if (!input.descriptor.promptInjectedValues?.includes(input.value)) {
    return input.prompt;
  }
  return input.prompt.trim().length === 0
    ? ULTRATHINK_PROMPT_PREFIX
    : applyClaudePromptEffortPrefix(input.prompt, "ultrathink");
}

export function stripPromptInjectedEffortPrefix(prompt: string): string {
  return prompt.replace(/^Ultrathink:\s*/i, "");
}
