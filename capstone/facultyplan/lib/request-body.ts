import { AccessError } from '@/lib/access';

/** Bound bytes as they arrive, including requests without a Content-Length header. */
export async function readJsonBody<T = Record<string, unknown>>(
  request: Request,
  maximumBytes: number,
  tooLargeMessage = 'This request is too large.',
): Promise<T> {
  const contentType = request.headers
    .get('content-type')
    ?.split(';')[0]
    .trim()
    .toLowerCase();
  if (contentType !== 'application/json') {
    throw new AccessError(415, 'invalidRequest', 'Send this request as JSON.');
  }

  const declared = request.headers.get('content-length');
  let expected: number | null = null;
  if (declared !== null) {
    if (!/^\d+$/.test(declared)) {
      throw new AccessError(
        400,
        'invalidRequest',
        'The request body length is invalid.',
      );
    }
    expected = Number(declared);
    if (!Number.isSafeInteger(expected) || expected > maximumBytes) {
      throw new AccessError(413, 'requestTooLarge', tooLargeMessage);
    }
  }

  if (!request.body)
    throw new AccessError(
      400,
      'invalidRequest',
      'A JSON request body is required.',
    );
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const parts: string[] = [];
  let received = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > maximumBytes) {
        throw new AccessError(413, 'requestTooLarge', tooLargeMessage);
      }
      parts.push(decoder.decode(value, { stream: true }));
    }
    parts.push(decoder.decode());
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    if (error instanceof AccessError) throw error;
    throw new AccessError(
      400,
      'invalidRequest',
      'The request body could not be read as UTF-8 JSON.',
    );
  } finally {
    reader.releaseLock();
  }

  if (expected !== null && expected !== received) {
    throw new AccessError(
      400,
      'invalidRequest',
      'The request body length does not match its contents.',
    );
  }
  let body: unknown;
  try {
    body = JSON.parse(parts.join(''));
  } catch {
    throw new AccessError(
      400,
      'invalidRequest',
      'The request body is not valid JSON.',
    );
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AccessError(400, 'invalidRequest', 'Send a JSON object.');
  }
  return body as T;
}
