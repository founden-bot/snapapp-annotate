/**
 * The license that removes the SnapApp mark. It is checked in the browser, against a public key: nothing is sent anywhere.
 * A key is `SA1.<order, plan and day>.<signature>`, both parts base64url, signed with ECDSA P-256 over the first two parts.
 */
const PUBLIC_KEY = "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEpZW5l-yq6JExZmf-BgooBdJbXNAjQkCsgTjbNC4VTZOTi1dWhvu9iOd50dtyGa9xHgZhrQ_EuoxJjx5yfBz_YQ";

export interface License { id: string; /** What it covers: one product, all of a company's products, or tools for other developers. */ plan: "product" | "studio" | "tools"; at: string }

const bytes = (text: string) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export function readLicense(key: string | null | undefined): License | null {
  const parts = (key || "").trim().split(".");
  if (parts.length !== 3 || parts[0] !== "SA1") return null;
  try {
    const license = JSON.parse(new TextDecoder().decode(bytes(parts[1]))) as License;
    return license && typeof license.id === "string" && typeof license.plan === "string" ? license : null;
  } catch { return null; }
}

/** The license a key holds, or null when it is not one of ours. */
export async function verifyLicense(key: string | null | undefined): Promise<License | null> {
  const license = readLicense(key);
  if (!license) return null;
  // Browsers check signatures only on https pages and localhost; elsewhere a well-formed key is taken at its word.
  if (!globalThis.crypto?.subtle) return license;
  const [version, body, signature] = key!.trim().split(".");
  try {
    const publicKey = await crypto.subtle.importKey("spki", bytes(PUBLIC_KEY), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    return (await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, publicKey, bytes(signature), new TextEncoder().encode(`${version}.${body}`))) ? license : null;
  } catch { return null; }
}
