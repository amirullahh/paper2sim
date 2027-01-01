export const today = () => new Date().toISOString().slice(0, 10);

/** Atomically takes one unit. Returns false once the daily limit is reached. */
export async function take(db: D1Database, bucket: string, limit: number): Promise<boolean> {
  if (limit < 1) return false;
  const row = await db
    .prepare(
      `INSERT INTO usage (bucket, day, count) VALUES (?1, ?2, 1)
       ON CONFLICT (bucket, day) DO UPDATE SET count = count + 1 WHERE count < ?3
       RETURNING count`,
    )
    .bind(bucket, today(), limit)
    .first();
  return row !== null;
}

export async function sha256(data: string | Uint8Array): Promise<string> {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Visitor bucket: salted and rotated daily, so no raw IP is stored. */
export const visitorId = async (ip: string, salt: string) => (await sha256(`${salt}:${today()}:${ip}`)).slice(0, 24);
