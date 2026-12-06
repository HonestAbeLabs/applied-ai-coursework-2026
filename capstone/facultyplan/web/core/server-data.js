import { getDatabaseBinding } from '@/db';
import { AccessError } from '@/lib/access';
export function getPilotDatabase() {
    return getDatabaseBinding();
}
export function databaseError(error) {
    if (error instanceof AccessError)
        return Response.json({ error: error.message, code: error.code }, { status: error.status, headers: { 'Cache-Control': 'private, no-store' } });
    const message = error instanceof Error ? error.message : 'Unexpected database error';
    const unavailable = message.includes('database is unavailable') ||
        message.includes('no such table') ||
        message.includes('D1');
    return Response.json({
        error: unavailable
            ? 'Persistent storage is temporarily unavailable. Your current screen has not been changed.'
            : 'The request could not be saved. Please try again.',
    }, { status: unavailable ? 503 : 500 });
}
