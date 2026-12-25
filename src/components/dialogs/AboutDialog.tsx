import { Dialog, DialogContent, DialogHeader } from "@/components/ui/dialog";
import { ThemedIcon } from "@/components/shared/ThemedIcon";
import { useTranslation } from "react-i18next";
import { getTranslatedAppName, AppId } from "@/utils/i18n";

interface AboutDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  metadata: {
    name: string;
    version: string;
    creator: {
      name: string;
      url: string;
    };
    github: string;
    icon: string;
  };
  appId?: AppId;
}

export function AboutDialog({
  isOpen,
  onOpenChange,
  metadata,
  appId,
}: AboutDialogProps) {
  const { t } = useTranslation();
  
  // Use translated app name if appId is provided, otherwise fall back to metadata.name
  const displayName = appId ? getTranslatedAppName(appId) : metadata.name;

  const dialogContent = (
    <div className="flex flex-col items-center justify-center space-y-2 py-8 px-6">
      <div>
        <ThemedIcon
          name={metadata.icon}
          alt="App Icon"
          className="size-12 mx-auto [image-rendering:pixelated]"
        />
      </div>
      <div
        className="space-y-0 text-center font-os-ui text-[12px]"
      >
        <div
          className="!text-3xl font-medium font-apple-garamond"
        >
          {displayName}
        </div>
        <p className="text-neutral-500 mb-2">{t("common.dialog.version")} {metadata.version}</p>
        <p>
          {t("common.dialog.madeBy")}{" "}
          <a
            href={metadata.creator.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-os-link hover:underline"
          >
            {metadata.creator.name}
          </a>
        </p>
        <p>
          <a
            href={metadata.github}
            target="_blank"
            rel="noopener noreferrer"
            className="text-os-link hover:underline"
          >
            {t("common.dialog.openInGitHub")}
          </a>
        </p>
      </div>
    </div>
  );

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        className="w-fit min-w-[280px] max-w-[400px]"
      >
        <DialogHeader>{t("common.dialog.aboutApp", { appName: displayName })}</DialogHeader>
        {dialogContent}
      </DialogContent>
    </Dialog>
  );
}
