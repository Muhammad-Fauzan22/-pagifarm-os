/** Explicit projections: new private properties are never exposed by default. */
const staffBasic = ['id','fullName','role','isActive','createdAt','updatedAt'] as const;
const staffPrivate = ['username','email','phone','mustChangePassword','lastLoginAt','financeDelegated','permissionOverrides'] as const;
const sharedSettings = ['id','farmName','farmLocation','approachingHarvestDays','defaultSurvivalPct','defaultLossPct','monitoringPhMin','monitoringPhMax','monitoringPpmMin','monitoringPpmMax','monitoringTempMax','reminderLeadMinutes','harvestGradeDisposition','pageGuides','updatedAt'] as const;
function pick(row: Record<string, unknown>, keys: readonly string[]) {
  return Object.fromEntries(keys.filter(key => Object.prototype.hasOwnProperty.call(row, key)).map(key => [key, row[key]]));
}
export function projectStaff(row: Record<string, unknown>, full = true) {
  return pick(row, full ? [...staffBasic, ...staffPrivate] : staffBasic);
}
export function projectSharedSettings(row: Record<string, unknown>) {
  return pick(row, sharedSettings);
}

function requestError(message: string, status: number): never {
  throw Object.assign(new Error(message), { status });
}
export const MAX_REQUEST_BYTES = 40_000;
/** Limit bytes before concatenation/JSON parsing; reject invalid top-level envelopes. */
export async function readCommandEnvelope(req: Request): Promise<Record<string, unknown>> {
  const length = req.headers.get('content-length');
  if (length && Number(length) > MAX_REQUEST_BYTES) requestError('Permintaan terlalu besar.', 413);
  const reader = req.body?.getReader();
  if (!reader) requestError('Badan permintaan wajib diisi.', 400);
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0, raw = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_REQUEST_BYTES) {
        void reader.cancel().catch(() => undefined);
        requestError('Permintaan terlalu besar.', 413);
      }
      raw += decoder.decode(value, { stream: true });
    }
    raw += decoder.decode();
  } catch (e) {
    if (e instanceof Error && 'status' in e) throw e;
    requestError('Badan permintaan tidak valid.', 400);
  } finally { reader.releaseLock(); }
  let envelope: unknown;
  try { envelope = JSON.parse(raw); } catch { requestError('JSON tidak valid.', 400); }
  if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)) requestError('Permintaan tidak valid.', 400);
  const body = envelope as Record<string, unknown>;
  if (typeof body.command !== 'string' || !body.command.trim() || body.command.length > 80 ||
    !Array.isArray(body.args) || body.args.length > 10) requestError('Struktur perintah tidak valid.', 400);
  return body;
}
