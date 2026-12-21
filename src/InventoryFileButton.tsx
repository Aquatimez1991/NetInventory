import { FileUp } from "lucide-react";
import { useRef } from "react";

export function InventoryFileButton({
  label,
  disabled,
  pick,
  primary = false,
}: {
  label: string;
  disabled: boolean;
  pick: (files: File[]) => void;
  primary?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        type="file"
        hidden
        ref={input}
        multiple
        accept=".json,.csv,.tsv,application/json,text/csv,text/tab-separated-values"
        aria-label="Fichas JSON o tabla de equipos"
        onChange={(e) => {
          const batch = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (batch.length && !disabled) pick(batch);
        }}
      />
      <button
        type="button"
        className={primary ? "primary" : undefined}
        disabled={disabled}
        onClick={() => input.current?.click()}
      >
        <FileUp /> {label}
      </button>
    </>
  );
}
