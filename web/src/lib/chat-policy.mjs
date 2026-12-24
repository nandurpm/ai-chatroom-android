// Public deployments must never forward anonymous requests using site-owned keys.
export const MAX_REQUEST_BYTES = 512 * 1024;
export class RequestPolicyError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export function getProvider(map, id) {
  return typeof id === "string" && Object.hasOwn(map, id) ? map[id] : null;
}

export function requestApiKey(value) {
  let key = typeof value === "string" ? value.trim() : "";
  if ((key.startsWith('"') && key.endsWith('"')) || (key.startsWith("'") && key.endsWith("'"))) {
    key = key.slice(1, -1).trim();
  }
  key = key.replace(/^Bearer\s+/i, "").trim();
  if (!key || key.length > 10000 || /[\r\n]/.test(key)) {
    throw new RequestPolicyError("Add a valid API key for this participant.", 400);
  }
  return key;
}

export async function readBoundedJson(request, max = MAX_REQUEST_BYTES) {
  const length = request.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > max)) {
    throw new RequestPolicyError("Request body is too large or invalid.", 413);
  }
  if (!request.body) throw new RequestPolicyError("Invalid JSON request.", 400);
  const reader = request.body.getReader();
  const chunks = [];
  let received = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > max) {
        await reader.cancel().catch(() => {});
        throw new RequestPolicyError("Request body is too large.", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new RequestPolicyError("Invalid JSON request.", 400);
  }
}
