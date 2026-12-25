import { ThemedIcon } from "@/components/shared/ThemedIcon";
import type { GroupedSpotlightResult } from "./spotlightSearchUtils";

type SpotlightResultIconProps = {
  result: GroupedSpotlightResult;
  iconPx: number;
};

export function SpotlightResultIcon({
  result,
  iconPx,
}: SpotlightResultIconProps) {
  return (
    <ThemedIcon
      name={result.icon}
      alt=""
      className="flex-shrink-0 [image-rendering:pixelated]"
      style={{
        width: iconPx,
        height: iconPx,
      }}
    />
  );
}
