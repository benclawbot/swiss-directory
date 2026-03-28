import React, { useCallback, useRef, useState } from 'react';
import { Upload, X, RefreshCw } from 'lucide-react';
import { useUpload } from '../../hooks/useUpload';
import { Spinner } from './Button';

export interface ImageUploadProps {
  listingId?: string;
  onUploadComplete?: (key: string, url: string) => void;
  existingPhotos?: string[];
}

export function ImageUpload({ listingId, onUploadComplete, existingPhotos = [] }: ImageUploadProps) {
  const { upload, state } = useUpload({ listingId });
  const [dragging, setDragging] = useState(false);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const processFile = useCallback(
    async (file: File) => {
      setValidationError(null);

      const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
      const maxBytes = 5 * 1024 * 1024;

      if (!allowedTypes.includes(file.type)) {
        setValidationError(`Unsupported type: ${file.type}. Use JPEG, PNG, or WebP.`);
        return;
      }
      if (file.size > maxBytes) {
        setValidationError(`File too large. Maximum 5MB.`);
        return;
      }

      // Show local preview while uploading
      const localUrl = URL.createObjectURL(file);
      setPreviewUrls(prev => [...prev, localUrl]);

      const result = await upload(file);
      if (result) {
        onUploadComplete?.(result.key, result.url);
      } else {
        // Remove preview on failure
        setPreviewUrls(prev => prev.filter(u => u !== localUrl));
      }
    },
    [upload, onUploadComplete],
  );

  const handleFiles = useCallback(
    (files: FileList | null) => {
      if (!files || files.length === 0) return;
      for (const file of Array.from(files)) {
        processFile(file);
      }
    },
    [processFile],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      handleFiles(e.dataTransfer.files);
    },
    [handleFiles],
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(true);
  }, []);

  const handleDragLeave = useCallback(() => setDragging(false), []);

  const removePreview = useCallback((url: string) => {
    setPreviewUrls(prev => prev.filter(u => u !== url));
    URL.revokeObjectURL(url);
  }, []);

  const retry = useCallback(() => {
    setValidationError(null);
    inputRef.current?.click();
  }, []);

  return (
    <div>
      {/* Dropzone */}
      <div
        onClick={() => !state.uploading && inputRef.current?.click()}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        style={{
          border: `2px dashed ${dragging ? 'var(--color-primary)' : validationError ? '#ef4444' : 'var(--color-border)'}`,
          borderRadius: '8px',
          padding: '32px',
          textAlign: 'center',
          cursor: state.uploading ? 'not-allowed' : 'pointer',
          background: dragging ? 'rgba(37, 99, 235, 0.04)' : 'transparent',
          transition: 'border-color 0.15s, background 0.15s',
          opacity: state.uploading ? 0.7 : 1,
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          style={{ display: 'none' }}
          onChange={e => handleFiles(e.target.files)}
        />

        {state.uploading ? (
          <div>
            <Spinner size={24} />
            <p style={{ marginTop: '12px', color: 'var(--color-text-muted)', fontSize: '14px' }}>
              Uploading… {state.progress}%
            </p>
            {/* Progress bar */}
            <div style={{
              marginTop: '12px',
              height: '4px',
              background: 'var(--color-border)',
              borderRadius: '4px',
              overflow: 'hidden',
            }}>
              <div style={{
                height: '100%',
                width: `${state.progress}%`,
                background: 'var(--color-primary)',
                transition: 'width 0.2s ease',
              }} />
            </div>
          </div>
        ) : (
          <div>
            <Upload size={28} color={dragging ? 'var(--color-primary)' : 'var(--color-text-muted)'} style={{ margin: '0 auto' }} />
            <p style={{ marginTop: '12px', fontSize: '15px', fontWeight: 500 }}>
              Drop images here or <span style={{ color: 'var(--color-primary)' }}>browse</span>
            </p>
            <p style={{ marginTop: '4px', color: 'var(--color-text-muted)', fontSize: '13px' }}>
              JPEG, PNG, WebP · max 5MB
            </p>
          </div>
        )}
      </div>

      {/* Validation error */}
      {validationError && (
        <div style={{
          marginTop: '8px',
          padding: '10px 12px',
          background: '#fef2f2',
          border: '1px solid #fecaca',
          borderRadius: '6px',
          color: '#dc2626',
          fontSize: '13px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}>
          <span>{validationError}</span>
          <button onClick={retry} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#dc2626', padding: '2px' }}>
            <RefreshCw size={14} />
          </button>
        </div>
      )}

      {/* Upload error from hook */}
      {state.error && !validationError && (
        <div style={{
          marginTop: '8px',
          padding: '10px 12px',
          background: '#fef2f2',
          border: '1px solid #fecaca',
          borderRadius: '6px',
          color: '#dc2626',
          fontSize: '13px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}>
          <span>{state.error}</span>
          <button onClick={retry} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#dc2626', padding: '2px' }}>
            <RefreshCw size={14} />
          </button>
        </div>
      )}

      {/* Existing photos */}
      {existingPhotos.length > 0 && (
        <div style={{ marginTop: '16px' }}>
          <p style={{ fontSize: '13px', color: 'var(--color-text-muted)', marginBottom: '8px', fontWeight: 500 }}>
            Existing photos
          </p>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {existingPhotos.map((key, i) => (
              <div key={key} style={{ position: 'relative' }}>
                <img
                  src={key}
                  alt={`Existing photo ${i + 1}`}
                  style={{
                    width: '80px',
                    height: '80px',
                    objectFit: 'cover',
                    borderRadius: '6px',
                    border: '1px solid var(--color-border)',
                  }}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Local preview thumbnails */}
      {previewUrls.length > 0 && (
        <div style={{ marginTop: '16px' }}>
          <p style={{ fontSize: '13px', color: 'var(--color-text-muted)', marginBottom: '8px', fontWeight: 500 }}>
            Pending upload
          </p>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {previewUrls.map(url => (
              <div key={url} style={{ position: 'relative' }}>
                <img
                  src={url}
                  alt="Preview"
                  style={{
                    width: '80px',
                    height: '80px',
                    objectFit: 'cover',
                    borderRadius: '6px',
                    border: '1px solid var(--color-border)',
                    opacity: 0.7,
                  }}
                />
                <button
                  onClick={() => removePreview(url)}
                  style={{
                    position: 'absolute',
                    top: '-6px',
                    right: '-6px',
                    background: '#ef4444',
                    border: 'none',
                    borderRadius: '50%',
                    width: '18px',
                    height: '18px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#fff',
                    padding: 0,
                  }}
                >
                  <X size={10} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
