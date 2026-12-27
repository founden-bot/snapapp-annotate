/**
 * The finished picture as a file for FormData, for both ways an app sends one. React Native's own networking (bare apps,
 * XMLHttpRequest, axios) wants `{ uri, name, type }`; Expo's `fetch` refuses that and asks the file for its `bytes()`.
 * `bytes` is not among the listed properties, because React Native copies those over to the phone's side.
 */
export function fileOf(uri: string, base64: string, type: string): Blob {
  const file = { uri, name: `photo.${type === "image/jpeg" ? "jpg" : type.slice(6)}`, type }, size = Math.floor((base64.replace(/=+$/, "").length * 3) / 4);
  Object.defineProperties(file, { size: { value: size }, bytes: { value: async () => bytesOf(base64, size) }, arrayBuffer: { value: async () => bytesOf(base64, size).buffer } });
  return file as unknown as Blob;
}

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function bytesOf(base64: string, size: number): Uint8Array {
  const value = new Uint8Array(128), out = new Uint8Array(size);
  for (let i = 0; i < 64; i++) value[LETTERS.charCodeAt(i)] = i;
  // The letters past the end count as 0, and what they would write lies past the end of the array.
  for (let i = 0, at = 0; at < size; i += 4) {
    const four = (value[base64.charCodeAt(i)]! << 18) | (value[base64.charCodeAt(i + 1)]! << 12) | ((value[base64.charCodeAt(i + 2)] ?? 0) << 6) | (value[base64.charCodeAt(i + 3)] ?? 0);
    out[at++] = four >> 16; out[at++] = (four >> 8) & 255; out[at++] = four & 255;
  }
  return out;
}
