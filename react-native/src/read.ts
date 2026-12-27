/** The picture an app has, as base64. XMLHttpRequest reads file:, content: and web addresses on both systems; not every `fetch` does. */
export function readPicture(image: string | { uri: string } | { base64: string }): Promise<string> {
  if (typeof image === "object" && "base64" in image) return Promise.resolve(image.base64.replace(/^data:[^,]*,/, "").replace(/\s+/g, ""));
  const uri = typeof image === "string" ? image : image?.uri;
  if (!uri) return Promise.reject(new Error("There is no picture to open: `image` is empty."));
  const inline = /^data:[^,]*;base64,/.exec(uri);
  if (inline) return Promise.resolve(uri.slice(inline[0].length));
  if (!/^[a-z][a-z0-9+.-]*:/i.test(uri)) uri.startsWith("/") || fail(uri);
  return new Promise((resolve, reject) => {
    const refuse = () => reject(new Error(`The picture could not be read: ${uri.slice(0, 200)}`));
    const request = new XMLHttpRequest();
    request.onerror = refuse;
    request.ontimeout = refuse;
    request.onload = () => {
      // Files answer 0 or 200, a web address answers with its own status.
      if (request.status >= 400 || !request.response) return refuse();
      const blob = request.response as Blob & { close?(): void }, reader = new FileReader();
      reader.onerror = refuse;
      reader.onload = () => { blob.close?.(); const text = String(reader.result); resolve(text.slice(text.indexOf(",") + 1)); };
      reader.readAsDataURL(blob);
    };
    request.open("GET", uri.startsWith("/") ? `file://${uri}` : uri);
    request.responseType = "blob";
    request.send();
  });
}

function fail(uri: string): never { throw new Error(`"${uri.slice(0, 100)}" is not the address of a picture. A picture built into the app with require() has none on Android: give it as { base64 }.`); }
