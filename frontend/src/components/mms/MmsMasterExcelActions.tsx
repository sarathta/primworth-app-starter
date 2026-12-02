import { useRef } from 'react';
import { Button } from 'primereact/button';

type MmsMasterExcelActionsProps = {
  importing: boolean;
  onTemplate: () => void;
  onExport: () => void;
  onFile: (file: File) => void;
};

export function MmsMasterExcelActions({ importing, onTemplate, onExport, onFile }: MmsMasterExcelActionsProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      <Button
        type="button"
        label="Template"
        icon="pi pi-download"
        size="small"
        severity="secondary"
        outlined
        disabled={importing}
        onClick={onTemplate}
      />
      <Button
        type="button"
        label="Export"
        icon="pi pi-file-excel"
        size="small"
        severity="secondary"
        outlined
        disabled={importing}
        onClick={onExport}
      />
      <Button
        type="button"
        label="Upload"
        icon="pi pi-upload"
        size="small"
        severity="secondary"
        outlined
        loading={importing}
        onClick={() => inputRef.current?.click()}
      />
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        className="hidden-file-input"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) onFile(file);
        }}
      />
    </>
  );
}
