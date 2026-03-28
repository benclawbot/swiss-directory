import { useState, useCallback } from 'react';

const API_BASE = 'https://swiss-directory-api.benclawbot.workers.dev';

export interface UploadOptions {
  listingId?: string;
  maxSizeMB?: number;
  allowedTypes?: string[];
}

export interface UploadState {
  uploading: boolean;
  progress: number;
  error: string | null;
  result: { key: string; url: string } | null;
}

interface PresignedResponse {
  upload_url: string;
  key: string;
  expires_in_seconds: number;
}

export function useUpload(options?: UploadOptions) {
  const maxSizeMB = options?.maxSizeMB ?? 5;
  const allowedTypes = options?.allowedTypes ?? ['image/jpeg', 'image/png', 'image/webp'];

  const [state, setState] = useState<UploadState>({
    uploading: false,
    progress: 0,
    error: null,
    result: null,
  });

  const upload = useCallback(
    async (file: File): Promise<{ key: string; url: string } | null> => {
      setState({ uploading: true, progress: 0, error: null, result: null });

      // Validate type
      if (!allowedTypes.includes(file.type)) {
        const msg = `File type ${file.type} not allowed. Allowed: ${allowedTypes.join(', ')}`;
        setState(s => ({ ...s, uploading: false, error: msg }));
        return null;
      }

      // Validate size
      const maxBytes = maxSizeMB * 1024 * 1024;
      if (file.size > maxBytes) {
        const msg = `File too large. Maximum size is ${maxSizeMB}MB.`;
        setState(s => ({ ...s, uploading: false, error: msg }));
        return null;
      }

      const token = localStorage.getItem('token');
      if (!token) {
        setState(s => ({ ...s, uploading: false, error: 'Not authenticated. Please log in.' }));
        return null;
      }

      try {
        // Step 1: Get presigned URL
        const presignedRes = await fetch(`${API_BASE}/api/upload/url`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            filename: file.name,
            content_type: file.type,
            listing_id: options?.listingId,
          }),
        });

        if (!presignedRes.ok) {
          const body = await presignedRes.json().catch(() => ({}));
          throw new Error(body.error || `Presign failed: HTTP ${presignedRes.status}`);
        }

        const { upload_url, key }: PresignedResponse = await presignedRes.json();

        // Step 2: PUT file directly to R2 via XHR for progress tracking
        const result = await new Promise<{ key: string; url: string }>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open('PUT', upload_url);
          xhr.setRequestHeader('Content-Type', file.type);

          xhr.upload.onprogress = (e) => {
            if (e.lengthComputable) {
              const pct = Math.round((e.loaded / e.total) * 100);
              setState(s => ({ ...s, progress: pct }));
            }
          };

          xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
              // The public GET URL is the R2 public URL + key
              const url = upload_url.split('?')[0]; // strip query params
              resolve({ key, url });
            } else {
              reject(new Error(`Upload failed: HTTP ${xhr.status}`));
            }
          };

          xhr.onerror = () => reject(new Error('Network error during upload'));
          xhr.onabort = () => reject(new Error('Upload aborted'));

          xhr.send(file);
        });

        setState({ uploading: false, progress: 100, error: null, result });
        return result;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Upload failed';
        setState(s => ({ ...s, uploading: false, error: msg }));
        return null;
      }
    },
    [allowedTypes, maxSizeMB, options?.listingId],
  );

  return { upload, state };
}
