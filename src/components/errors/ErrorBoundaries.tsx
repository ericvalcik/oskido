import React from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
} from "@/components/ui/dialog";
import { ThemedIcon } from "@/components/shared/ThemedIcon";
import { cn } from "@/lib/utils";
import type { AppId } from "@/config/appRegistry";
import { reportRuntimeCrash } from "@/utils/errorReporting";

type CrashDialogScope = "app" | "desktop";

interface ErrorBoundaryBaseProps {
  children: React.ReactNode;
  fallback: (error: Error) => React.ReactNode;
  onError?: (error: Error, info: React.ErrorInfo) => void;
}

interface ErrorBoundaryBaseState {
  error: Error | null;
}

interface CrashDialogProps {
  scope: CrashDialogScope;
  titleBarLabel: string;
  heading: string;
  description: string;
  primaryActionLabel: string;
  onPrimaryAction: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  error: Error;
}

export interface AppErrorBoundaryProps {
  children: React.ReactNode;
  appId: AppId;
  appName: string;
  instanceId: string;
  onRelaunch: () => void;
  onQuit: () => void;
  onCrash?: () => void;
}

export interface DesktopErrorBoundaryProps {
  children: React.ReactNode;
}

class ErrorBoundaryBase extends React.Component<
  ErrorBoundaryBaseProps,
  ErrorBoundaryBaseState
> {
  state: ErrorBoundaryBaseState = {
    error: null,
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryBaseState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    this.props.onError?.(error, info);
  }

  render(): React.ReactNode {
    if (this.state.error) {
      return this.props.fallback(this.state.error);
    }

    return this.props.children;
  }
}

function CrashDialog({
  scope,
  titleBarLabel,
  heading,
  description,
  primaryActionLabel,
  onPrimaryAction,
  secondaryActionLabel,
  onSecondaryAction,
  error,
}: CrashDialogProps) {
  const { t } = useTranslation();
  const primaryActionButtonRef = React.useRef<HTMLButtonElement>(null);
  const secondaryActionButtonRef = React.useRef<HTMLButtonElement>(null);

  const bodyTextClasses = "text-black text-[13px]";

  const handleDismissCrashDialog = onSecondaryAction ?? onPrimaryAction;

  const dialogBody = (
    <div
      className="p-5"
    >
      <div className="flex items-start gap-3">
        <ThemedIcon
          name="warn.png"
          alt={t("common.dialog.close", { defaultValue: "Warning" })}
          className="mt-0.5 size-8 shrink-0 [image-rendering:pixelated]"
          width={32}
          height={32}
        />
        <div className="min-w-0 flex-1 space-y-1.5">
          <p
            className="text-black text-[13px] font-semibold"
          >
            {heading}
          </p>

          <DialogDescription className={cn(bodyTextClasses, "mt-0")}>
            {description}
          </DialogDescription>

          {import.meta.env.DEV ? (
            <div
              className="rounded border border-black/15 bg-black/5 px-2 py-1.5 text-black/80 font-os-mono text-[10px]"
            >
              {error.name}: {error.message || "Unknown error"}
            </div>
          ) : null}

          <div className="flex justify-end gap-2 pt-0.5">
            {secondaryActionLabel && onSecondaryAction ? (
              <Button
                ref={secondaryActionButtonRef}
                variant="secondary"
                onClick={onSecondaryAction}
                className="text-[13px]"
              >
                {secondaryActionLabel}
              </Button>
            ) : null}
            <Button
              ref={primaryActionButtonRef}
              variant="default"
              onClick={onPrimaryAction}
              className="text-[13px]"
            >
              {primaryActionLabel}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <Dialog
      open={true}
      modal={scope === "desktop"}
      onOpenChange={(open) => {
        if (!open) {
          handleDismissCrashDialog();
        }
      }}
    >
      {scope === "app" ? (
        <div
          role="presentation"
          className="fixed inset-0 z-[49] bg-black/20"
          onClick={handleDismissCrashDialog}
        />
      ) : null}
      <DialogContent
        overlayClassName={
          scope === "app"
            ? "bg-black/20 pointer-events-none"
            : "bg-black/25"
        }
        className="max-w-[420px]"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          primaryActionButtonRef.current?.focus();
        }}
        onEscapeKeyDown={(event) => {
          event.preventDefault();
        }}
        onPointerDownOutside={(event) => {
          event.preventDefault();
        }}
      >
        <DialogHeader>{titleBarLabel}</DialogHeader>
        {dialogBody}
      </DialogContent>
    </Dialog>
  );
}

export function AppErrorBoundary({
  children,
  appId,
  appName,
  instanceId,
  onRelaunch,
  onQuit,
  onCrash,
}: AppErrorBoundaryProps) {
  const { t } = useTranslation();

  return (
    <ErrorBoundaryBase
      fallback={(error) => (
        <CrashDialog
          scope="app"
          titleBarLabel={appName}
          heading={t("common.errorBoundaries.appHeading", {
            appName,
            defaultValue: "{{appName}} quit unexpectedly.",
          })}
          description={t("common.errorBoundaries.appDescription", {
            defaultValue:
              "Relaunch it to open a fresh window, or quit this crashed window. Other open apps will keep running.",
          })}
          primaryActionLabel={t("common.errorBoundaries.relaunch", {
            defaultValue: "Relaunch",
          })}
          onPrimaryAction={onRelaunch}
          secondaryActionLabel={t("common.dock.quit", {
            defaultValue: "Quit",
          })}
          onSecondaryAction={onQuit}
          error={error}
        />
      )}
      onError={(error, info) => {
        onCrash?.();
        reportRuntimeCrash(error, {
          scope: "app",
          boundary: "AppErrorBoundary",
          appId,
          appName,
          instanceId,
          componentStack: info.componentStack,
        });
      }}
    >
      {children}
    </ErrorBoundaryBase>
  );
}

export function DesktopErrorBoundary({
  children,
}: DesktopErrorBoundaryProps) {
  const { t } = useTranslation();

  return (
    <ErrorBoundaryBase
      fallback={(error) => (
        <CrashDialog
          scope="desktop"
          titleBarLabel="oskido"
          heading={t("common.errorBoundaries.desktopHeading", {
            defaultValue: "Desktop quit unexpectedly.",
          })}
          description={t("common.errorBoundaries.desktopDescription", {
            defaultValue:
              "Reload oskido to restore the Dock, Desktop, and menu bar.",
          })}
          primaryActionLabel={t("common.errorBoundaries.reloadDesktop", {
            defaultValue: "Reload Desktop",
          })}
          onPrimaryAction={() => window.location.reload()}
          error={error}
        />
      )}
      onError={(error, info) => {
        reportRuntimeCrash(error, {
          scope: "desktop",
          boundary: "DesktopErrorBoundary",
          componentStack: info.componentStack,
        });
      }}
    >
      {children}
    </ErrorBoundaryBase>
  );
}
