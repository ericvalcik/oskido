import { Dialog, DialogContent, DialogHeader } from "@/components/ui/dialog";
import { useTranslation } from "react-i18next";
import { getNonFinderApps } from "@/config/appRegistry";
import { useAppStore } from "@/stores/useAppStore";
import { cn } from "@/lib/utils";
import { useMemo, useState } from "react";
import { ThemedIcon } from "@/components/shared/ThemedIcon";
import { getTranslatedAppName } from "@/utils/i18n";
import type { AppId } from "@/config/appRegistry";

interface AboutFinderDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

interface AppMemoryUsage {
  name: string;
  memoryMB: number;
  percentage: number;
}

export function AboutFinderDialog({
  isOpen,
  onOpenChange,
}: AboutFinderDialogProps) {
  const { t } = useTranslation();
  const instances = useAppStore((state) => state.instances);
  const version = useAppStore((state) => state.ryOSVersion);
  const buildNumber = useAppStore((state) => state.ryOSBuildNumber);
  const buildTime = useAppStore((state) => state.ryOSBuildTime);
  const [versionDisplayMode, setVersionDisplayMode] = useState(0); // 0: version, 1: commit, 2: date

  const memoryUsage = useMemo(() => {
    const totalMemory = 32; // 32MB total memory
    const systemUsage = 8.5; // System takes about 8.5MB
    const apps = getNonFinderApps();

    // Derive open app IDs from instances
    const openAppIds = new Set<AppId>();
    Object.values(instances).forEach((instance) => {
      if (instance.isOpen) {
        openAppIds.add(instance.appId);
      }
    });

    // Get only open apps
    const openApps = apps.filter((app) => openAppIds.has(app.id as AppId));

    // Calculate memory usage for system and open apps (limited to 4)
    const appUsages: AppMemoryUsage[] = [
      {
        name: t("common.aboutThisMac.system"),
        memoryMB: systemUsage,
        percentage: (systemUsage / totalMemory) * 100,
      },
      ...openApps.map((app, index) => {
        const memory = 1.5 + index * 0.5; // Simulate different memory usage per app
        return {
          name: getTranslatedAppName(app.id),
          memoryMB: memory,
          percentage: (memory / totalMemory) * 100,
        };
      }),
    ];

    return appUsages;
  }, [instances, t]);

  const totalUsedMemory = useMemo(() => {
    return memoryUsage.reduce((acc, app) => acc + app.memoryMB, 0);
  }, [memoryUsage]);

  const aboutFinderSmallClass = "about-finder-small font-os-ui text-[13px]";

  const dialogContent = (
    <div className="about-finder-dialog p-4">
      <div className="flex">
        {/* Right side with system info */}
        <div className="space-y-3 flex-1 ">
          <div className="flex flex-row items-center space-x-2 p-2 px-4">
            <div className="about-finder-branding flex flex-col w-1/3 items-center">
              <ThemedIcon
                name="mac-classic.png"
                alt="Happy Mac"
                className="size-10 mb-1 mr-0"
              />
              <div className="font-apple-garamond text-2xl">oskido</div>
              <div
                className={cn(
                  aboutFinderSmallClass,
                  "cursor-pointer select-none transition-opacity hover:opacity-70 text-neutral-500"
                )}
                onClick={() => setVersionDisplayMode((prev) => (prev + 1) % 3)}
                title={t("common.aboutThisMac.clickToToggle")}
              >
                {versionDisplayMode === 0
                  ? (version || "...")
                  : versionDisplayMode === 1
                  ? (buildNumber || "...")
                  : (buildTime ? new Date(buildTime).toLocaleDateString() : "...")
                }
              </div>
            </div>

            <div className="flex-1 space-y-4">
              <div className={aboutFinderSmallClass}>
                <div>{t("common.aboutThisMac.builtInMemory")}: 32{t("common.aboutThisMac.mb")}</div>
                <div>{t("common.aboutThisMac.virtualMemory")}: {t("common.aboutThisMac.virtualMemoryOff")}</div>
                <div>
                  {t("common.aboutThisMac.largestUnusedBlock")}: {(32 - totalUsedMemory).toFixed(1)}{t("common.aboutThisMac.mb")}
                </div>
              </div>
              <div className="text-neutral-500 font-os-ui text-[11px]">
                <p>{t("common.aboutThisMac.basedOn")}</p>
                <p>© Ryo Lu. 1992-{new Date().getFullYear()}</p>
              </div>
            </div>
          </div>
          <hr
            // Theme-aware divider so dark mode lifts the rule to a faint
            // white-on-dark hairline instead of the bright neutral-300 stripe.
            style={{ borderTopColor: "var(--os-color-separator)" }}
          />

          {/* Memory usage bars */}
          <div className={cn("space-y-2 p-2 px-4 pb-4", aboutFinderSmallClass)}>
            {memoryUsage.map((app) => (
              <div className="flex flex-row items-center gap-1" key={app.name}>
                <div className="flex justify-between w-full">
                  <div className="w-1/2 truncate">{app.name}</div>
                  <div className="w-1/3">{app.memoryMB.toFixed(1)} {t("common.aboutThisMac.mb")}</div>
                </div>
                <div className="h-2 w-full aqua-progress">
                  <div
                    className="h-full transition-all duration-200 aqua-progress-fill"
                    style={{ width: `${app.percentage}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className="max-w-[400px]">
        <DialogHeader>{t("common.aboutThisMac.title")}</DialogHeader>
        {dialogContent}
      </DialogContent>
    </Dialog>
  );
}
