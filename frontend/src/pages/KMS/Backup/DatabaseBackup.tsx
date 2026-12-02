import { useRef, useState } from 'react';
import { Button } from 'primereact/button';
import { getFileNameFromContentDisposition, readApiErrorMessage } from '@/services/api';
import { kmsService } from '@/services/kmsService';
import { useAppToast } from '@/hooks/useAppToast';
import './DatabaseBackup.scss';

export default function DatabaseBackup() {
  const toast = useAppToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [downloading, setDownloading] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const downloadBackup = async () => {
    setDownloading(true);

    try {
      const response = await kmsService.downloadDbBackup();
      const blob = response.blob;

      if (!blob || blob.size === 0) {
        toast.warn('Backup file is empty or unavailable.', 'Backup');
        return;
      }

      const fileName =
        getFileNameFromContentDisposition(response.headers.get('content-disposition')) ||
        `KMS_Backup_${new Date().toISOString().replace(/[:.]/g, '-')}.sql`;

      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);

      toast.success(`${fileName} downloaded successfully.`, 'Backup ready');
    } catch (error) {
      toast.warn(await readApiErrorMessage(error, 'Failed to download database backup.'), 'Backup');
    } finally {
      setDownloading(false);
    }
  };

  const onFileSelected = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSelectedFile(event.target.files?.[0] ?? null);
  };

  const clearFile = () => {
    setSelectedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const restoreBackup = async () => {
    if (!selectedFile) {
      toast.warn('Please select a .sql backup file to restore.', 'Backup');
      return;
    }

    setRestoring(true);

    try {
      const response = await kmsService.restoreDbBackup(selectedFile);
      toast.success(response?.message?.trim() || 'Database restored successfully.', 'Restore complete');
      clearFile();
    } catch (error) {
      toast.warn(await readApiErrorMessage(error, 'Failed to restore database backup.'), 'Backup');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <section className="backup-screen">
      <div className="page-shell">
        <header className="page-header">
          <div className="page-header__icon">
            <i className="pi pi-database" />
          </div>
          <div className="page-header__text">
            <h1>Database Backup</h1>
            <p>Download a full database backup or restore from a previously saved .sql file.</p>
          </div>
        </header>

        <div className="backup-grid">
          <article className="backup-card">
            <div className="backup-card__icon">
              <i className="pi pi-download" />
            </div>
            <h2>Take Backup</h2>
            <p>Create a PostgreSQL backup of the current KMS database and download the .sql file.</p>
            <Button
              label="Download Backup"
              icon="pi pi-download"
              severity="success"
              loading={downloading}
              onClick={downloadBackup}
            />
          </article>

          <article className="backup-card">
            <div className="backup-card__icon restore">
              <i className="pi pi-upload" />
            </div>
            <h2>Restore Backup</h2>
            <p>Upload a previously downloaded .sql backup file to restore the database.</p>

            <label className="file-picker">
              <input
                ref={fileInputRef}
                type="file"
                accept=".sql,.backup,.dump"
                onChange={onFileSelected}
              />
              <span className="file-picker__btn">
                <i className="pi pi-file" />
                Choose backup file
              </span>
            </label>

            {selectedFile && (
              <div className="selected-file">
                <span>{selectedFile.name}</span>
                <button type="button" className="clear-btn" onClick={clearFile}>
                  <i className="pi pi-times" />
                </button>
              </div>
            )}

            <Button
              label="Restore Database"
              icon="pi pi-refresh"
              severity="success"
              loading={restoring}
              disabled={!selectedFile}
              onClick={restoreBackup}
            />
          </article>
        </div>
      </div>
    </section>
  );
}
