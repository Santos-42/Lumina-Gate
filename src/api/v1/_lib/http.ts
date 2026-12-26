export const SESSION_COOKIE_NAME = 'lg_session';
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24; // 24 jam

const SECURITY_HEADERS: Record<string, string> = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

export function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {}
): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    ...SECURITY_HEADERS,
    ...extraHeaders,
  });
  return new Response(JSON.stringify(data), { status, headers });
}

export function errorResponse(
  status: number,
  code: string,
  message: string,
  extraHeaders: Record<string, string> = {}
): Response {
  return jsonResponse({ ok: false, error: { code, message } }, status, extraHeaders);
}

export function isHttpsRequest(request: Request): boolean {
  const proto = request.headers.get('x-forwarded-proto');
  if (proto) {
    return proto.split(',')[0]?.trim().toLowerCase() === 'https';
  }
  try {
    return new URL(request.url).protocol === 'https:';
  } catch {
    return false;
  }
}

export function parseCookies(request: Request): Record<string, string> {
  const header = request.headers.get('cookie');
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(value);
      } catch {
        result[key] = value;
      }
    }
  }
  return result;
}

export function buildSessionCookie(token: string, request: Request): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_MAX_AGE_SECONDS}`,
  ];
  if (isHttpsRequest(request)) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function buildClearSessionCookie(request: Request): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isHttpsRequest(request)) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

const MUTATING_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

/**
 * Proteksi CSRF (CWE-352): validasi Origin / Referer / Sec-Fetch-Site untuk mutasi.
 * Permintaan tanpa header browser (non-browser / unit test) tetap diizinkan.
 */
export function verifyCsrfOrigin(request: Request): Response | null {
  const method = request.method.toUpperCase();
  if (!MUTATING_METHODS.has(method)) return null;

  let expectedOrigin: string;
  try {
    expectedOrigin = new URL(request.url).origin;
  } catch {
    return errorResponse(400, 'INVALID_REQUEST_URL', 'URL permintaan tidak valid.');
  }

  const secFetchSite = request.headers.get('sec-fetch-site')?.trim().toLowerCase();
  if (secFetchSite === 'cross-site') {
    return errorResponse(
      403,
      'CSRF_ORIGIN_MISMATCH',
      'Permintaan lintas-origin ditolak oleh proteksi CSRF.'
    );
  }

  const originHeader = request.headers.get('origin');
  if (originHeader !== null) {
    const trimmed = originHeader.trim();
    if (!trimmed || trimmed.toLowerCase() === 'null') {
      return errorResponse(
        403,
        'CSRF_ORIGIN_MISMATCH',
        'Permintaan lintas-origin ditolak oleh proteksi CSRF.'
      );
    }
    try {
      if (new URL(trimmed).origin !== expectedOrigin) {
        return errorResponse(
          403,
          'CSRF_ORIGIN_MISMATCH',
          'Permintaan lintas-origin ditolak oleh proteksi CSRF.'
        );
      }
    } catch {
      return errorResponse(
        403,
        'CSRF_ORIGIN_MISMATCH',
        'Permintaan lintas-origin ditolak oleh proteksi CSRF.'
      );
    }
    return null;
  }

  const refererHeader = request.headers.get('referer');
  if (refererHeader !== null) {
    const trimmed = refererHeader.trim();
    if (!trimmed) {
      return errorResponse(
        403,
        'CSRF_ORIGIN_MISMATCH',
        'Permintaan lintas-origin ditolak oleh proteksi CSRF.'
      );
    }
    try {
      if (new URL(trimmed).origin !== expectedOrigin) {
        return errorResponse(
          403,
          'CSRF_ORIGIN_MISMATCH',
          'Permintaan lintas-origin ditolak oleh proteksi CSRF.'
        );
      }
    } catch {
      return errorResponse(
        403,
        'CSRF_ORIGIN_MISMATCH',
        'Permintaan lintas-origin ditolak oleh proteksi CSRF.'
      );
    }
  }

  return null;
}

export async function readJsonBody<T>(
  request: Request,
  maxBytes = 64 * 1024
): Promise<{ ok: true; data: T } | { ok: false; response: Response }> {
  const contentLength = Number(request.headers.get('content-length') || '0');
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    return {
      ok: false,
      response: errorResponse(413, 'PAYLOAD_TOO_LARGE', 'Ukuran payload melebihi batas aman 64 KB.'),
    };
  }
  try {
    const text = await request.text();
    const byteLength = new TextEncoder().encode(text).byteLength;
    if (byteLength > maxBytes) {
      return {
        ok: false,
        response: errorResponse(413, 'PAYLOAD_TOO_LARGE', 'Ukuran payload melebihi batas aman 64 KB.'),
      };
    }
    if (!text.trim()) {
      return { ok: true, data: {} as T };
    }
    return { ok: true, data: JSON.parse(text) as T };
  } catch {
    return {
      ok: false,
      response: errorResponse(400, 'INVALID_JSON', 'Format body JSON tidak valid.'),
    };
  }
}
