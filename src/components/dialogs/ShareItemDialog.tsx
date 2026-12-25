import React, { useRef, useEffect, Suspense } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import type { AppId } from "@/config/appRegistryData";
import { generateAppShareUrl } from "@/utils/sharedUrl";

// Lazy-load qrcode.react so it isn't bundled with always-mounted menus;
// it's only fetched while the share dialog is actually open.
const QRCodeSVG = React.lazy(() =>
  import("qrcode.react").then((m) => ({ default: m.QRCodeSVG }))
);

interface ShareItemDialogProps {
  isOpen: boolean;
  onClose: () => void;
  appId: AppId;
  appName: string;
}

/** Link and QR code that open an app directly. */
export function ShareItemDialog({
  isOpen,
  onClose,
  appId,
  appName,
}: ShareItemDialogProps) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const shareUrl = generateAppShareUrl(appId);
  const itemType = t("common.dialog.share.itemTypes.app");
  const itemTypeInSentence = itemType.toLowerCase();

  useEffect(() => {
    if (!isOpen || !inputRef.current) return;
    inputRef.current.focus();
    inputRef.current.select();
    inputRef.current.scrollLeft = 0;
  }, [isOpen]);

  const handleCopyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success(t("common.dialog.share.linkCopied"), {
        description: t("common.dialog.share.linkCopiedToClipboard", { itemType }),
      });
      onClose();
    } catch (err) {
      console.error("Failed to copy text: ", err);
      toast.error(t("common.dialog.share.failedToCopyLink"), {
        description: t("common.dialog.share.couldNotCopyToClipboard"),
      });
      // Leave the link selected so it can be copied by hand
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="bg-os-window-bg border-[length:var(--os-metrics-border-width)] border-os-window rounded-os shadow-os-window max-w-xs"
        onKeyDown={(e: React.KeyboardEvent) => e.stopPropagation()}
      >
        <DialogHeader>{t("common.dialog.share.shareItem", { itemType })}</DialogHeader>
        <DialogDescription className="sr-only">
          {t("common.dialog.share.shareItemViaLinkOrQrCode", { itemType: itemTypeInSentence })}
        </DialogDescription>
        <div className="p-3 w-full">
          <div className="flex flex-col items-center space-y-3 w-full">
            <div className="bg-white p-1.5 size-32 flex items-center justify-center">
              <Suspense fallback={null}>
                <QRCodeSVG value={shareUrl} size={112} level="M" className="size-28" />
              </Suspense>
            </div>
            <p className="text-neutral-500 text-center mt-0 mb-4 break-words w-[80%] font-geneva-12 text-xs">
              {t("common.dialog.share.shareLinkOrScanToOpen", { itemType: itemTypeInSentence })}
              {`: ${appName}`}
            </p>
            <Input
              ref={inputRef}
              value={shareUrl}
              readOnly
              aria-label={t("common.dialog.share.shareLinkFor", { itemType: itemTypeInSentence })}
              className="shadow-none h-8 w-full text-sm"
            />
          </div>

          <DialogFooter className="mt-2 flex justify-end gap-1">
            <Button
              onClick={handleCopyToClipboard}
              variant="retro"
              className="w-full h-7 font-geneva-12 text-[12px]"
            >
              {t("common.dialog.share.copyLink")}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
