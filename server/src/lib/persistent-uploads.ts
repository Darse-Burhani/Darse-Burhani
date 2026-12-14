import prisma from "./prisma";

let tableEnsured = false;

async function ensureUploadedFilesTable(): Promise<void> {
  if (tableEnsured) return;
  await prisma.$executeRaw`
    CREATE TABLE IF NOT EXISTS uploaded_files (
      filename TEXT PRIMARY KEY,
      mime_type TEXT NOT NULL,
      data BYTEA NOT NULL,
      size_bytes INTEGER NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  tableEnsured = true;
}

/**
 * Persists an uploaded file in Supabase Postgres so it survives ephemeral
 * container restarts/redeploys on Northflank.
 */
export async function savePersistentUpload(
  filename: string,
  mimeType: string,
  buffer: Buffer
): Promise<void> {
  await ensureUploadedFilesTable();
  await prisma.$executeRaw`
    INSERT INTO uploaded_files (filename, mime_type, data, size_bytes)
    VALUES (${filename}, ${mimeType}, ${buffer}, ${buffer.length})
    ON CONFLICT (filename) DO UPDATE
      SET mime_type = EXCLUDED.mime_type,
          data = EXCLUDED.data,
          size_bytes = EXCLUDED.size_bytes
  `;
}

/**
 * Retrieves a persisted upload from Supabase Postgres by filename.
 */
export async function getPersistentUpload(
  filename: string
): Promise<{ mimeType: string; data: Buffer } | null> {
  await ensureUploadedFilesTable();
  const rows = await prisma.$queryRaw<
    Array<{ mime_type: string; data: Buffer | Uint8Array }>
  >`
    SELECT mime_type, data FROM uploaded_files WHERE filename = ${filename} LIMIT 1
  `;
  if (!rows || rows.length === 0) return null;
  const row = rows[0];
  return {
    mimeType: row.mime_type || "application/octet-stream",
    data: Buffer.isBuffer(row.data) ? row.data : Buffer.from(row.data),
  };
}
