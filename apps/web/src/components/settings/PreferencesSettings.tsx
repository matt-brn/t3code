import {
  DEFAULT_UNIFIED_SETTINGS,
  type DefaultThreadModelPreference,
} from "@t3tools/contracts/settings";
import type {
  ProviderInteractionMode,
  ProviderKind,
  ProviderOptionSelection,
  RuntimeMode,
} from "@t3tools/contracts";
import { BrainCircuitIcon, BotIcon, LockIcon } from "lucide-react";
import { useMemo } from "react";

import { useSettings, useUpdateSettings } from "../../hooks/useSettings";
import {
  getAppModelOptions,
  resolveDefaultThreadModelPreference,
  resolveAppModelSelection,
} from "../../modelSelection";
import {
  formatProviderKindLabel,
  getDefaultServerModel,
  getProviderDisplayName,
  getProviderModels,
} from "../../providerModels";
import { useServerProviders } from "../../rpc/serverState";
import { TraitsPicker } from "../chat/TraitsPicker";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import {
  SettingResetButton,
  SettingsPageContainer,
  SettingsRow,
  SettingsSection,
} from "./settingsLayout";

const LATEST_MODEL_VALUE = "__latest__";
const PROVIDER_ORDER: readonly ProviderKind[] = ["codex", "claudeAgent", "opencode", "cursor"];

const RUNTIME_MODE_OPTIONS: ReadonlyArray<{
  value: RuntimeMode;
  label: string;
  description: string;
}> = [
  {
    value: "full-access",
    label: "Full access",
    description: "Allow commands and edits without prompts.",
  },
  {
    value: "auto-accept-edits",
    label: "Auto-accept edits",
    description: "Auto-approve edits, ask before other actions.",
  },
  {
    value: "approval-required",
    label: "Supervised",
    description: "Ask before commands and file changes.",
  },
];

const INTERACTION_MODE_OPTIONS: ReadonlyArray<{
  value: ProviderInteractionMode;
  label: string;
  description: string;
}> = [
  {
    value: "default",
    label: "Build",
    description: "Start new threads ready to make changes.",
  },
  {
    value: "plan",
    label: "Plan",
    description: "Start new threads in planning mode.",
  },
];

function withPreferenceOptions(
  preference: Omit<DefaultThreadModelPreference, "options">,
  options: ReadonlyArray<ProviderOptionSelection> | null | undefined,
): DefaultThreadModelPreference {
  return {
    ...preference,
    ...(options && options.length > 0 ? { options: [...options] } : {}),
  };
}

function findModelName(
  models: ReadonlyArray<{ slug: string; name: string }>,
  slug: string,
): string {
  return models.find((model) => model.slug === slug)?.name ?? slug;
}

export function PreferencesSettings() {
  const settings = useSettings();
  const providers = useServerProviders();
  const { updateSettings } = useUpdateSettings();
  const preference = settings.defaultThreadModelPreference;
  const providerModels = getProviderModels(providers, preference.provider);
  const modelOptions = getAppModelOptions(settings, providers, preference.provider, preference.model);
  const latestModel = getDefaultServerModel(providers, preference.provider);
  const resolvedSelection = useMemo(
    () => resolveDefaultThreadModelPreference(settings, providers),
    [providers, settings],
  );
  const selectedModel =
    preference.model === null
      ? latestModel
      : resolveAppModelSelection(preference.provider, settings, providers, preference.model);
  const selectedModelName = findModelName(modelOptions, selectedModel);
  const resolvedProviderName = getProviderDisplayName(providers, resolvedSelection.provider);
  const preferenceProviderName = getProviderDisplayName(providers, preference.provider);
  const selectedRuntimeMode =
    RUNTIME_MODE_OPTIONS.find((option) => option.value === settings.defaultThreadRuntimeMode) ??
    RUNTIME_MODE_OPTIONS[0]!;
  const selectedInteractionMode =
    INTERACTION_MODE_OPTIONS.find(
      (option) => option.value === settings.defaultThreadInteractionMode,
    ) ?? INTERACTION_MODE_OPTIONS[0]!;

  const updateModelPreference = (nextPreference: DefaultThreadModelPreference) => {
    updateSettings({ defaultThreadModelPreference: nextPreference });
  };

  return (
    <SettingsPageContainer>
      <SettingsSection title="New threads" icon={<BotIcon className="size-3.5" />}>
        <SettingsRow
          title="Default provider"
          description="Choose which provider new threads start with."
          resetAction={
            <SettingResetButton
              label="default provider"
              onClick={() =>
                updateModelPreference(DEFAULT_UNIFIED_SETTINGS.defaultThreadModelPreference)
              }
            />
          }
          control={
            <Select
              value={preference.provider}
              onValueChange={(value) =>
                updateModelPreference({
                  provider: value as ProviderKind,
                  model: null,
                })
              }
            >
              <SelectTrigger className="w-full sm:w-44" aria-label="Default provider">
                <SelectValue>{preferenceProviderName}</SelectValue>
              </SelectTrigger>
              <SelectPopup align="end" alignItemWithTrigger={false}>
                {PROVIDER_ORDER.map((provider) => (
                  <SelectItem key={provider} value={provider}>
                    {getProviderDisplayName(providers, provider) || formatProviderKindLabel(provider)}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          }
        />
        <SettingsRow
          title="Default model"
          description="Use a specific model or follow the provider default as available models change."
          status={
            preference.model === null ? (
              <span>
                Resolves to <span className="font-medium text-foreground">{selectedModelName}</span>
                {resolvedSelection.provider !== preference.provider ? (
                  <>
                    {" "}
                    through{" "}
                    <span className="font-medium text-foreground">{resolvedProviderName}</span>
                  </>
                ) : null}
                .
              </span>
            ) : null
          }
          control={
            <Select
              value={preference.model ?? LATEST_MODEL_VALUE}
              onValueChange={(value) =>
                updateModelPreference({
                  provider: preference.provider,
                  model: value === LATEST_MODEL_VALUE ? null : value,
                })
              }
            >
              <SelectTrigger className="w-full sm:w-56" aria-label="Default model">
                <SelectValue>
                  {preference.model === null
                    ? `Latest from ${preferenceProviderName}`
                    : selectedModelName}
                </SelectValue>
              </SelectTrigger>
              <SelectPopup align="end" alignItemWithTrigger={false}>
                <SelectItem value={LATEST_MODEL_VALUE}>
                  Latest from {preferenceProviderName}
                </SelectItem>
                {modelOptions.map((model) => (
                  <SelectItem key={model.slug} value={model.slug}>
                    {model.name}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          }
        />
        <SettingsRow
          title="Thinking"
          description="Set the default reasoning, thinking, fast mode, context, or agent options supported by the selected model."
          control={
            <TraitsPicker
              provider={preference.provider}
              models={providerModels}
              model={selectedModel}
              prompt=""
              onPromptChange={() => undefined}
              modelOptions={preference.options}
              allowPromptInjectedEffort={false}
              triggerVariant="outline"
              onModelOptionsChange={(nextOptions) =>
                updateModelPreference(
                  withPreferenceOptions(
                    {
                      provider: preference.provider,
                      model: preference.model,
                    },
                    nextOptions,
                  ),
                )
              }
            />
          }
        />
      </SettingsSection>

      <SettingsSection title="Access" icon={<LockIcon className="size-3.5" />}>
        <SettingsRow
          title="Default access mode"
          description={selectedRuntimeMode.description}
          resetAction={
            <SettingResetButton
              label="default access mode"
              onClick={() =>
                updateSettings({
                  defaultThreadRuntimeMode: DEFAULT_UNIFIED_SETTINGS.defaultThreadRuntimeMode,
                })
              }
            />
          }
          control={
            <Select
              value={settings.defaultThreadRuntimeMode}
              onValueChange={(value) =>
                updateSettings({ defaultThreadRuntimeMode: value as RuntimeMode })
              }
            >
              <SelectTrigger className="w-full sm:w-48" aria-label="Default access mode">
                <SelectValue>{selectedRuntimeMode.label}</SelectValue>
              </SelectTrigger>
              <SelectPopup align="end" alignItemWithTrigger={false}>
                {RUNTIME_MODE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value} className="min-w-64 py-2">
                    <div className="grid min-w-0 gap-0.5">
                      <span className="font-medium text-foreground">{option.label}</span>
                      <span className="text-xs leading-4 text-muted-foreground">
                        {option.description}
                      </span>
                    </div>
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          }
        />
      </SettingsSection>

      <SettingsSection title="Mode" icon={<BrainCircuitIcon className="size-3.5" />}>
        <SettingsRow
          title="Default mode"
          description={selectedInteractionMode.description}
          resetAction={
            <SettingResetButton
              label="default mode"
              onClick={() =>
                updateSettings({
                  defaultThreadInteractionMode:
                    DEFAULT_UNIFIED_SETTINGS.defaultThreadInteractionMode,
                })
              }
            />
          }
          control={
            <Select
              value={settings.defaultThreadInteractionMode}
              onValueChange={(value) =>
                updateSettings({
                  defaultThreadInteractionMode: value as ProviderInteractionMode,
                })
              }
            >
              <SelectTrigger className="w-full sm:w-36" aria-label="Default mode">
                <SelectValue>{selectedInteractionMode.label}</SelectValue>
              </SelectTrigger>
              <SelectPopup align="end" alignItemWithTrigger={false}>
                {INTERACTION_MODE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          }
        />
      </SettingsSection>
    </SettingsPageContainer>
  );
}
