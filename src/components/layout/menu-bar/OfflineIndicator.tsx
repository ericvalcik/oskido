import { useTranslation } from "react-i18next";
import { WifiSlash } from "@phosphor-icons/react";
import { useOffline } from "@/hooks/useOffline";

export function OfflineIndicator() {
  const { t } = useTranslation();
  const isOffline = useOffline();

  if (!isOffline) return null;

  return (
    <div
      className="flex items-center"
      style={{
        marginRight: "8px",
        color: "var(--os-color-menubar-text)",
      }}
      title={t("common.menuBar.offline")}
    >
      <WifiSlash
        className="h-4 w-4"
        weight="bold"
        style={{
          opacity: 0.7,
        }}
      />
    </div>
  );
}
