/**
 * Refuse files dropped where nothing accepts them. The browser would otherwise
 * leave the page and open the file. Returns a function that removes the guard.
 */
export function blockStrayFileDrops(): () => void {
  const refuse = (event: DragEvent) => {
    if (event.defaultPrevented || !event.dataTransfer) return;
    if (!event.dataTransfer.types.includes("Files")) return;
    // A file field takes the drop itself
    if (event.target instanceof HTMLInputElement && event.target.type === "file") {
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = "none";
  };
  window.addEventListener("dragover", refuse);
  window.addEventListener("drop", refuse);
  return () => {
    window.removeEventListener("dragover", refuse);
    window.removeEventListener("drop", refuse);
  };
}
