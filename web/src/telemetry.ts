/**
 * Usage telemetry from the browser.
 *
 * Only counts and timings are sent: provider, model, page count, byte size,
 * duration, status. Never a file name, never document contents, never anything
 * extracted from the page. Failures are swallowed on purpose, because telemetry
 * must not interrupt an operator mid batch.
 */
export type RunReport = {
  provider: 'local' | 'cloud:gemini' | 'cloud:llamacloud' | 'other';
  model?: string;
  source: 'client_asserted' | 'server';
  pages?: number;
  bytes?: number;
  durationMs?: number;
  status: 'ok' | 'error' | 'cancelled';
  errorCode?: string;
  exported?: boolean;
};

export async function logRun(report: RunReport): Promise<void> {
  try {
    await fetch('/api/run-log', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(report),
    });
  } catch {
    // ignore
  }
}
