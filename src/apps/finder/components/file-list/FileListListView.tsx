import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ListRowItem } from "./ListRowItem";
import { SelectionMarqueeOverlay } from "./SelectionMarqueeOverlay";
import type { FileListViewModel } from "./useFileList";

export function FileListListView(vm: FileListViewModel) {
  const {
    files,
    dropTargetPath,
    selectedFiles,
    containerRef,
    listTableKey,
    selectionMarqueeProps,
    onItemContextMenu,
    handleFileOpen,
    handleFileSelect,
    getFileType,
    getIconPath,
    getDisplayName,
    getListIconAlt,
    containerDragHandlers,
    itemDragHandlers,
    t,
  } = vm;

  const listHeaderTextClass = "text-[11px]";
  const listBodyTextClass = "text-[12px]";

  return (
    <div
      ref={containerRef}
      className="relative font-geneva-12"
      {...containerDragHandlers}
    >
      <Table key={listTableKey} className="min-w-[480px]">
        <TableHeader>
          <TableRow className={`${listHeaderTextClass} border-none font-normal`}>
            <TableHead className="font-normal h-[24px]">
              {t("apps.finder.tableHeaders.name")}
            </TableHead>
            <TableHead className="font-normal h-[24px]">
              {t("apps.finder.tableHeaders.type")}
            </TableHead>
            <TableHead className="font-normal h-[24px] whitespace-nowrap">
              {t("apps.finder.tableHeaders.size")}
            </TableHead>
            <TableHead className="font-normal h-[24px] whitespace-nowrap">
              {t("apps.finder.tableHeaders.modified")}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className={listBodyTextClass}>
          {files.map((file) => (
            <ListRowItem
              key={file.path}
              file={file}
              selectedFiles={selectedFiles}
              dropTargetPath={dropTargetPath}
              onItemContextMenu={onItemContextMenu}
              onFileOpen={handleFileOpen}
              onFileSelect={handleFileSelect}
              getIconPath={getIconPath}
              getDisplayName={getDisplayName}
              getFileType={getFileType}
              getListIconAlt={getListIconAlt}
              {...itemDragHandlers}
            />
          ))}
        </TableBody>
      </Table>
      {selectionMarqueeProps ? (
        <SelectionMarqueeOverlay {...selectionMarqueeProps} />
      ) : null}
    </div>
  );
}
