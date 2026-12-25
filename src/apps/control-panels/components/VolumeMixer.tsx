import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { SpeakerHigh, Cursor } from "@phosphor-icons/react";
import { useSound, Sounds } from "@/hooks/useSound";
import { useTranslation } from "react-i18next";

export interface VolumeMixerProps {
  masterVolume: number;
  setMasterVolume: (value: number) => void;
  setPrevMasterVolume: (value: number) => void;
  handleMasterMuteToggle: () => void;
  uiVolume: number;
  setUiVolume: (value: number) => void;
  setPrevUiVolume: (value: number) => void;
  handleUiMuteToggle: () => void;
}

export function VolumeMixer({
  masterVolume,
  setMasterVolume,
  setPrevMasterVolume,
  handleMasterMuteToggle,
  uiVolume,
  setUiVolume,
  setPrevUiVolume,
  handleUiMuteToggle,
}: VolumeMixerProps) {
  const { play: playVolumeChangeSound } = useSound(Sounds.VOLUME_CHANGE);
  const { t } = useTranslation();
  return (
    <TooltipProvider>
      <div className="flex justify-around items-end py-2">
        {/* Master Volume */}
        <div className="flex flex-col items-center gap-0">
          <Slider
            orientation="vertical"
            min={0}
            max={1}
            step={0.05}
            value={[masterVolume]}
            onValueChange={(v) => {
              setMasterVolume(v[0]);
              if (v[0] > 0) setPrevMasterVolume(v[0]);
            }}
            onValueCommit={() => {
              playVolumeChangeSound();
            }}
            className="h-18 w-5"
          />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                onClick={handleMasterMuteToggle}
                className={`h-8 w-8 ${masterVolume === 0 ? "opacity-40" : ""}`}
              >
                <SpeakerHigh size={14} weight="fill" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">
              <p>{t("apps.control-panels.masterVolume")}</p>
            </TooltipContent>
          </Tooltip>
          <p className="text-[10px] font-geneva-12 text-neutral-600">{t("apps.control-panels.master")}</p>
        </div>

        {/* UI Volume */}
        <div className="flex flex-col items-center gap-0">
          <Slider
            orientation="vertical"
            min={0}
            max={1}
            step={0.05}
            value={[uiVolume]}
            onValueChange={(v) => {
              setUiVolume(v[0]);
              if (v[0] > 0) setPrevUiVolume(v[0]);
            }}
            onValueCommit={() => {
              playVolumeChangeSound();
            }}
            className="h-18 w-5"
          />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                onClick={handleUiMuteToggle}
                className={`h-8 w-8 ${uiVolume === 0 ? "opacity-40" : ""}`}
              >
                <Cursor size={14} weight="fill" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">
              <p>{t("apps.control-panels.uiVolume")}</p>
            </TooltipContent>
          </Tooltip>
          <p className="text-[10px] font-geneva-12 text-neutral-600">{t("apps.control-panels.ui")}</p>
        </div>

      </div>
    </TooltipProvider>
  );
}
