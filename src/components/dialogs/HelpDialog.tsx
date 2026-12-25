import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { Dialog, DialogContent, DialogHeader } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";
import { getTranslatedAppName, type AppId } from "@/utils/i18n";

interface HelpCardProps {
  icon: ReactNode;
  title: string;
  description: string;
}

function HelpCard({ icon, title, description }: HelpCardProps) {
  return (
    <div className="flex gap-3 rounded-os bg-black/5 p-3 transition-colors sm:block sm:p-4">
      <div
        className="flex shrink-0 items-start !text-[18px] sm:mb-0 sm:items-center"
        style={{ height: 22 }}
      >
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <h3
          className="leading-snug font-bold"
        >
          {title}
        </h3>
        <p
          className="mt-0.5 text-neutral-700 font-geneva-12 text-[10px]"
        >
          {description}
        </p>
      </div>
    </div>
  );
}

interface HelpDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  helpItems: HelpCardProps[];
  appName?: string; // Deprecated: use appId instead
  appId?: AppId; // Preferred: will use localized app name
}

function useHelpCardScrollerFade(isActive: boolean, itemCount: number) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [scrollEl, setScrollEl] = useState<HTMLDivElement | null>(null);
  const [fadeTop, setFadeTop] = useState(false);
  const [fadeBottom, setFadeBottom] = useState(false);

  const setScrollRef = useCallback((node: HTMLDivElement | null) => {
    scrollRef.current = node;
    setScrollEl(node);
  }, []);

  const updateFade = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;

    const { scrollTop, scrollHeight, clientHeight } = el;
    const maxScroll = scrollHeight - clientHeight;
    const canScroll = maxScroll > 1;

    setFadeTop(canScroll && scrollTop > 1);
    setFadeBottom(canScroll && scrollTop < maxScroll - 1);
  }, []);

  useEffect(() => {
    if (!isActive) {
      setFadeTop(false);
      setFadeBottom(false);
      return;
    }
    if (!scrollEl) return;

    scrollEl.scrollTop = 0;

    const scheduleUpdate = () => {
      requestAnimationFrame(() => {
        requestAnimationFrame(updateFade);
      });
    };

    scheduleUpdate();
    const measureTimer = window.setTimeout(updateFade, 150);

    scrollEl.addEventListener("scroll", updateFade, { passive: true });
    const resizeObserver = new ResizeObserver(scheduleUpdate);
    resizeObserver.observe(scrollEl);
    const content = scrollEl.firstElementChild;
    if (content) resizeObserver.observe(content);

    return () => {
      window.clearTimeout(measureTimer);
      scrollEl.removeEventListener("scroll", updateFade);
      resizeObserver.disconnect();
    };
  }, [isActive, itemCount, scrollEl, updateFade]);

  return { setScrollRef, fadeTop, fadeBottom };
}

export function HelpDialog({
  isOpen,
  onOpenChange,
  helpItems = [],
  appName,
  appId,
}: HelpDialogProps) {
  const { t } = useTranslation();

  // Use localized app name if appId is provided, otherwise fall back to appName
  const displayAppName = appId ? getTranslatedAppName(appId) : appName || "";
  const { setScrollRef, fadeTop, fadeBottom } = useHelpCardScrollerFade(
    isOpen,
    helpItems.length
  );

  const dialogContent = (
    <div className="p-6 pt-4">
      <div className="mb-4 flex items-center justify-between">
        <p
          className="text-2xl font-apple-garamond"
        >
          {t("common.dialog.welcomeTo", { appName: displayAppName })}
        </p>
      </div>
      <div
        ref={setScrollRef}
        className={cn(
          "help-dialog-card-scroller__viewport max-h-[min(calc(90dvh-11rem),28rem)] overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch]",
          fadeTop && "help-dialog-card-scroller__viewport--fade-top",
          fadeBottom && "help-dialog-card-scroller__viewport--fade-bottom"
        )}
      >
        <div className="grid grid-cols-1 gap-3 pb-2 sm:grid-cols-2 sm:gap-4 md:grid-cols-3">
          {helpItems.map((item) => (
            <HelpCard key={item.title} {...item} />
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        className="max-w-[min(600px,calc(100vw-1.5rem))] overflow-hidden"
      >
        <DialogHeader>{t("common.dialog.help")}</DialogHeader>
        {dialogContent}
      </DialogContent>
    </Dialog>
  );
}
