import * as React from "react";
import * as SwitchPrimitives from "@radix-ui/react-switch";
import { useSound, Sounds } from "@/hooks/useSound";

import { cn } from "@/lib/utils";

const Switch = (
  {
    ref,
    className,
    onCheckedChange,
    ...props
  }: React.ComponentPropsWithoutRef<typeof SwitchPrimitives.Root> & {
    ref?: React.Ref<React.ElementRef<typeof SwitchPrimitives.Root>>;
  }
) => {
  const { play: playClick } = useSound(Sounds.BUTTON_CLICK, 0.3);

  const handleCheckedChange = (checked: boolean) => {
    playClick();
    onCheckedChange?.(checked);
  };

  return (
    <SwitchPrimitives.Root
      className={cn(
        "peer os-switch inline-flex h-[16px] w-7 shrink-0 cursor-pointer items-center transition-colors focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      onCheckedChange={handleCheckedChange}
      {...props}
      ref={ref}
    >
      <SwitchPrimitives.Thumb
        className={cn(
          "os-switch-thumb pointer-events-none block h-[14px] w-[14px] rounded-full bg-white transition-transform will-change-transform",
          // macOSX needs a slight negative offset when unchecked to appear visually centered inside bordered track
          "data-[state=unchecked]:translate-x-[-2px]",
          // Translate by fixed distance when checked (Tailwind requires static class name)
          "data-[state=checked]:translate-x-[10px]"
        )}
      />
    </SwitchPrimitives.Root>
  );
};
Switch.displayName = SwitchPrimitives.Root.displayName;

export { Switch };
