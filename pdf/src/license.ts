/**
 * Offline license verification shared with SnapApp Annotate (`SA1.<payload>.<signature>`).
 * Checked locally in the browser against the ECDSA P-256 public key with zero network requests.
 */
const PUBLIC_KEY =
  "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEpZW5l-yq6JExZmf-BgooBdJbXNAjQkCsgTjbNC4VTZOTi1dWhvu9iOd50dtyGa9xHgZhrQ_EuoxJjx5yfBz_YQ";

export interface License {
  id: string;
  plan: "product" | "studio" | "tools";
  at: string;
}

function decodeBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const normalized = text.replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(normalized);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

export function readLicense(key: string | null | undefined): License | null {
  const parts = (key || "").trim().split(".");
  if (parts.length !== 3 || parts[0] !== "SA1") return null;
  try {
    const license = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[1]))) as License;
    return license && typeof license.id === "string" && typeof license.plan === "string" ? license : null;
  } catch {
    return null;
  }
}

export async function verifyLicense(key: string | null | undefined): Promise<License | null> {
  const license = readLicense(key);
  if (!license) return null;
  if (!globalThis.crypto?.subtle) return license;
  const [version, body, signature] = key!.trim().split(".");
  try {
    const publicKey = await crypto.subtle.importKey(
      "spki",
      decodeBase64Url(PUBLIC_KEY),
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );
    const payload = new TextEncoder().encode(`${version}.${body}`);
    const valid = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      publicKey,
      decodeBase64Url(signature),
      payload,
    );
    return valid ? license : null;
  } catch {
    return null;
  }
}
