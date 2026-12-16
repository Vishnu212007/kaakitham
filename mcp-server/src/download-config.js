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
  let effectiveMinutes = defaultTtlMinutes;
  if (ttlMinutes !== undefined) {
    effectiveMinutes = clampMinutes(ttlMinutes);
  } else if (ttlHours !== undefined) {
    const boundedHours = Math.min(MAX_TTL_HOURS, Math.max(MIN_TTL_HOURS, ttlHours));
    effectiveMinutes = clampMinutes(Math.round(boundedHours * 60));
  }

  return {
    effectiveMinutes,
    effectiveHours: effectiveMinutes / 60,
    ttlMs: Math.round(effectiveMinutes * 60 * 1000)
  };
}
