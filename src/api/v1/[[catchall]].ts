import { errorResponse } from './_lib/http';
import type { PagesContext } from './_lib/types';

/**
 * NEW-06: Catch-all handler untuk rute /api/v1/* yang tidak dikenali
 * agar selalu mengembalikan JSON 404 terstruktur (bukan HTML SPA fallback).
 */
export async function onRequest(context: PagesContext): Promise<Response> {
  const url = new URL(context.request.url);
  return errorResponse(
    404,
    'ROUTE_NOT_FOUND',
    `Endpoint ${context.request.method.toUpperCase()} ${url.pathname} tidak ditemukan.`
  );
}
