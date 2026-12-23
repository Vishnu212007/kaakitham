export const MIN_DOWNLOAD_TTL_MINUTES = 1;
export const MAX_DOWNLOAD_TTL_MINUTES = 10_080;
export const MIN_TTL_HOURS = 1;
export const MAX_TTL_HOURS = 72;

function clampMinutes(minutes) {
  return Math.min(MAX_DOWNLOAD_TTL_MINUTES, Math.max(MIN_DOWNLOAD_TTL_MINUTES, minutes));
}

export function getDefaultDownloadTtlMinutes(env = process.env) {
  const configuredMinutes = Number.parseFloat(env.DOWNLOAD_TTL_MINUTES ?? '');
  if (Number.isFinite(configuredMinutes)) return clampMinutes(configuredMinutes);

  const legacyHours = Number.parseFloat(env.FILE_TTL_HOURS ?? '');
  if (Number.isFinite(legacyHours)) {
    const boundedHours = Math.min(MAX_TTL_HOURS, Math.max(MIN_TTL_HOURS, legacyHours));
    return clampMinutes(Math.round(boundedHours * 60));
  }

  return 60;
}

export function resolveDownloadTtl({ ttlMinutes, ttlHours, defaultTtlMinutes }) {
  const safeDefault = Number.isFinite(defaultTtlMinutes) ? clampMinutes(defaultTtlMinutes) : 60;
  let effectiveMinutes = safeDefault;
  if (ttlMinutes !== undefined) {
    const parsedMinutes = typeof ttlMinutes === 'number' ? ttlMinutes : Number(ttlMinutes);
    if (!Number.isFinite(parsedMinutes)) {
      throw new Error('ttlMinutes must be a finite number.');
    }
    effectiveMinutes = clampMinutes(parsedMinutes);
  } else if (ttlHours !== undefined) {
    const parsedHours = typeof ttlHours === 'number' ? ttlHours : Number(ttlHours);
    if (!Number.isFinite(parsedHours)) {
      throw new Error('ttlHours must be a finite number.');
    }
    const boundedHours = Math.min(MAX_TTL_HOURS, Math.max(MIN_TTL_HOURS, parsedHours));
    effectiveMinutes = clampMinutes(Math.round(boundedHours * 60));
  }

  return {
    effectiveMinutes,
    effectiveHours: effectiveMinutes / 60,
    ttlMs: Math.round(effectiveMinutes * 60 * 1000)
  };
}
