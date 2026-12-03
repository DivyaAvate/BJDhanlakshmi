import path from 'path';

/**
 * True when a request path points at the server bundle (dist/server.cjs or its source map).
 *
 * In production express.static serves dist/, which also holds the esbuild server bundle.
 * Without this guard GET /server.cjs and /server.cjs.map download the full backend source.
 * The check decodes the path, normalizes it and tolerates the case/trailing-dot/space
 * variants that some file systems resolve to the same file.
 */
export function isServerBundlePath(requestPath: string): boolean {
  let decoded = String(requestPath || '');
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    // malformed escapes: check the raw path
  }
  const normalized = path.posix.normalize(decoded.replace(/\\/g, '/'));
  return /(^|\/)server\.cjs(\.map)?[.\s]*$/i.test(normalized);
}
