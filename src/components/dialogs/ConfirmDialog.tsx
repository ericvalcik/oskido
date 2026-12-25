import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useRef, useEffect } from "react";
import { useSound, Sounds } from "@/hooks/useSound";
import { ThemedIcon } from "@/components/shared/ThemedIcon";
import { useTranslation } from "react-i18next";

interface ConfirmDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  title: string;
  description: string;
}

export function ConfirmDialog({
  isOpen,
  onOpenChange,
  onConfirm,
  title,
  description,
}: ConfirmDialogProps) {
  const { t } = useTranslation();
  const confirmButtonRef = useRef<HTMLButtonElement>(null);
  const { play: playAlertSound } = useSound(Sounds.ALERT_SOSUMI);

  // Play sound when dialog opens
  useEffect(() => {
    if (isOpen) {
      playAlertSound();
    }
  }, [isOpen, playAlertSound]);

  const dialogContent = (
    <div className="p-6">
      <div className="flex gap-3 items-start">
        <ThemedIcon
          name="warn.png"
          alt="Warning"
          className="size-[32px] mt-0.5 [image-rendering:pixelated]"
          width={32}
          height={32}
        />
        <DialogDescription className="text-neutral-900 mb-2 font-geneva-12 text-[12px]">
          {description}
        </DialogDescription>
      </div>
      <DialogFooter className="mt-2 gap-1.5">
        <Button
          variant="retro"
          onClick={() => onOpenChange(false)}
          className="h-7 font-geneva-12 text-[12px]"
        >
          {t("common.dialog.cancel")}
        </Button>
        <Button
          variant="default"
          onClick={onConfirm}
          ref={confirmButtonRef}
          className="font-geneva-12 text-[12px]"
        >
          {t("common.dialog.confirm")}
        </Button>
      </DialogFooter>
    </div>
  );

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-[400px]"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          confirmButtonRef.current?.focus();
        }}
      >
        <DialogHeader>{title}</DialogHeader>
        {dialogContent}
      </DialogContent>
    </Dialog>
  );
}
