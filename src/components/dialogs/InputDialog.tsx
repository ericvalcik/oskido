import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useTranslation } from "react-i18next";

interface InputDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (value: string) => void;
  title: string;
  description: string;
  value: string;
  onChange: (value: string) => void;
  isLoading?: boolean;
  errorMessage?: string | null;
  // Additional actions support
  additionalActions?: Array<{
    label: string;
    onClick: () => void;
    variant?: "retro" | "destructive";
    position?: "left" | "right";
  }>;
  submitLabel?: string;
  showCancel?: boolean;
}

export function InputDialog({
  isOpen,
  onOpenChange,
  onSubmit,
  title,
  description,
  value,
  onChange,
  isLoading = false,
  errorMessage = null,
  additionalActions = [],
  submitLabel,
  showCancel = true,
}: InputDialogProps) {
  const { t } = useTranslation();
  const defaultSubmitLabel = submitLabel || t("common.dialog.save");
  const actionGroups = additionalActions.reduce<
    { left: typeof additionalActions; right: typeof additionalActions }
  >(
    (acc, action) => {
      if (action.position === "left") {
        acc.left.push(action);
      } else {
        acc.right.push(action);
      }
      return acc;
    },
    { left: [], right: [] }
  );

  const handleSubmit = () => {
    if (!isLoading) {
      onSubmit(value);
    }
  };

  const dialogContent = (
    <div className="p-4 px-6">
      <DialogDescription className="text-neutral-500 mb-2 font-geneva-12 text-[12px]">
        {description}
      </DialogDescription>
      <Input
        autoFocus
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter" && !isLoading) {
            handleSubmit();
          }
        }}
        className="shadow-none font-geneva-12 text-[12px]"
        disabled={isLoading}
      />
      {errorMessage && (
        <p className="text-red-600 text-sm mt-1">{errorMessage}</p>
      )}
      <DialogFooter className="mt-4 gap-1 sm:justify-between">
        <div className="flex gap-1 w-full sm:w-auto">
          {actionGroups.left.map((action) => (
              <Button
                key={`left-${action.label}-${action.variant || "retro"}`}
                variant={action.variant || "retro"}
                onClick={action.onClick}
                disabled={isLoading}
                className="w-full sm:w-auto h-7 font-geneva-12 text-[12px]"
              >
                {action.label}
              </Button>
            ))}
        </div>
        <div className="flex flex-col-reverse gap-2 w-full sm:w-auto sm:flex-row">
          {actionGroups.right.map((action) => (
              <Button
                key={`right-${action.label}-${action.variant || "retro"}`}
                variant={action.variant || "retro"}
                onClick={action.onClick}
                disabled={isLoading}
                className="w-full sm:w-auto h-7 font-geneva-12 text-[12px]"
              >
                {action.label}
              </Button>
            ))}
          {showCancel && (
            <Button
              variant="secondary"
              onClick={() => onOpenChange(false)}
              disabled={isLoading}
              className="w-full sm:w-auto font-geneva-12 text-[12px]"
            >
              {t("common.dialog.cancel")}
            </Button>
          )}
          <Button
            variant="default"
            onClick={handleSubmit}
            disabled={isLoading}
            className="w-full sm:w-auto font-geneva-12 text-[12px]"
          >
            {isLoading ? t("common.dialog.adding") : defaultSubmitLabel}
          </Button>
        </div>
      </DialogFooter>
    </div>
  );

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-[500px]"
        onKeyDown={(e: React.KeyboardEvent) => e.stopPropagation()}
      >
        <DialogHeader>{title}</DialogHeader>
        {dialogContent}
      </DialogContent>
    </Dialog>
  );
}
