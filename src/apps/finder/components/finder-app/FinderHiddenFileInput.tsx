import type { RefObject, ChangeEvent } from "react";

export function FinderHiddenFileInput({
  fileInputRef,
  onChange,
}: {
  fileInputRef: RefObject<HTMLInputElement | null>;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    <input
      type="file"
      ref={fileInputRef}
      className="hidden"
      accept=".png,.jpg,.jpeg,.gif,.webp,.bmp,.svg,.avif,.txt,.md,text/*"
      onChange={onChange}
    />
  );
}
