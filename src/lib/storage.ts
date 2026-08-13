/**
 * Storage utilities — File upload/download via Supabase Storage
 */
import { supabase } from './supabase';

const BUCKET = 'trackforge';

/**
 * Upload a file to Supabase Storage
 */
export async function uploadFile(
  file: File,
  path: string,
  options?: { upsert?: boolean }
): Promise<{ url: string; path: string } | null> {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, {
      cacheControl: '3600',
      upsert: options?.upsert ?? false,
    });

  if (error) {
    console.error('Upload error:', error);
    return null;
  }

  const { data: urlData } = supabase.storage
    .from(BUCKET)
    .getPublicUrl(data.path);

  return { url: urlData.publicUrl, path: data.path };
}

/**
 * Upload a design thumbnail (base64 data URL → file)
 */
export async function uploadThumbnail(
  dataUrl: string,
  projectId: string
): Promise<string | null> {
  // Convert data URL to blob
  const resp = await fetch(dataUrl);
  const blob = await resp.blob();
  const file = new File([blob], 'thumbnail.png', { type: 'image/png' });

  const path = `thumbnails/${projectId}.png`;
  const result = await uploadFile(file, path, { upsert: true });
  return result?.url ?? null;
}

/**
 * Upload a user avatar
 */
export async function uploadAvatar(
  file: File,
  userId: string
): Promise<string | null> {
  const ext = file.name.split('.').pop() || 'jpg';
  const path = `avatars/${userId}.${ext}`;
  const result = await uploadFile(file, path, { upsert: true });
  return result?.url ?? null;
}

/**
 * Delete a file from storage
 */
export async function deleteFile(path: string): Promise<boolean> {
  const { error } = await supabase.storage
    .from(BUCKET)
    .remove([path]);

  if (error) {
    console.error('Delete error:', error);
    return false;
  }

  return true;
}

/**
 * Get a signed URL for private downloads
 */
export async function getSignedUrl(
  path: string,
  expiresIn: number = 3600
): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, expiresIn);

  if (error) return null;
  return data.signedUrl;
}

/**
 * List files in a directory
 */
export async function listFiles(prefix: string) {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .list(prefix, { limit: 100, sortBy: { column: 'created_at', order: 'desc' } });

  if (error) return [];
  return data;
}
