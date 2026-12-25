import { Switch } from "@/components/ui/switch";
import { VolumeMixer, type VolumeMixerProps } from "../VolumeMixer";
import { ControlPanelsPrefFormRow } from "./ControlPanelsPrefFormRow";

export type SoundPaneContentProps = VolumeMixerProps & {
  t: (key: string, opts?: Record<string, unknown>) => string;
  uiSoundsEnabled: boolean;
  handleUISoundsChange: (enabled: boolean) => void;
};

export function SoundPaneContent({
  t,
  uiSoundsEnabled,
  handleUISoundsChange,
  ...mixerProps
}: SoundPaneContentProps) {
  return (
    <div className="control-panels-pref-form space-y-0 h-full overflow-y-auto">
      <div className="control-panels-pref-form-section">
        <ControlPanelsPrefFormRow
          label={t("apps.control-panels.uiSounds")}
          description={t("apps.control-panels.uiSoundsDescription")}
        >
          <Switch
            checked={uiSoundsEnabled}
            onCheckedChange={handleUISoundsChange}
            className="data-[state=checked]:bg-[#000000]"
          />
        </ControlPanelsPrefFormRow>
        <VolumeMixer {...mixerProps} />
      </div>
    </div>
  );
}
