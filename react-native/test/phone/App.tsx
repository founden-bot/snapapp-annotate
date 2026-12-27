/** What flow.yaml presses: the published package in a real app. Every answer is written on the screen, where the flow reads it. */
import { File, Paths } from "expo-file-system";
import { useState } from "react";
import { Image, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { useImageMarkup, type MarkupOptions, type MarkupResult } from "react-native-image-markup";

const HOST = Platform.OS === "android" ? "http://10.0.2.2:8099" : "http://localhost:8099";
/** A well-formed key nobody signed. A page that can check signatures refuses it and keeps the mark. */
const FORGED = "SA1.eyJpZCI6InRlc3QiLCJwbGFuIjoicHJvZHVjdCIsImF0IjoiMjAyNi0xMi0yNyJ9.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

export default function App() {
  const [markup, editor] = useImageMarkup({ licenseKey: FORGED });
  const [said, say] = useState("nothing yet"), [last, setLast] = useState<MarkupResult | null>(null);

  async function open(uri: string, options?: MarkupOptions) {
    say("open");
    try {
      const result = await markup(uri, options);
      if (!result) return say("cancelled");
      setLast(result);
      const form = () => { const body = new FormData(); body.append("photo", result.file); return body; };
      // Expo's fetch, and React Native's own networking.
      const one = await (await fetch(`${HOST}/upload`, { method: "POST", body: form() })).json() as { bytes: number };
      const two = await new Promise<{ bytes: number }>((resolve, reject) => {
        const request = new XMLHttpRequest();
        request.onload = () => resolve(JSON.parse(request.responseText));
        request.onerror = () => reject(new Error("the second upload failed"));
        request.open("POST", `${HOST}/upload`);
        request.send(form());
      });
      const bytes = (result.base64.length / 4) * 3 - (result.base64.match(/=*$/)?.[0].length ?? 0);
      say(`${result.width}x${result.height} ${result.type.slice(6)} ${result.state.shapes.map((shape) => shape.kind + ("text" in shape ? `(${shape.text})` : "")).join("+") || "no marks"} ${one.bytes === bytes && two.bytes === bytes ? "uploads whole" : `uploads ${one.bytes} and ${two.bytes} of ${bytes}`}`);
    } catch (error) { say(`error: ${(error as Error).message}`); }
  }
  /** A photo in the phone's own storage, as an image picker or the camera leaves it. */
  const file = async () => { const at = new File(Paths.cache, "photo.jpg"); if (!at.exists) await File.downloadFileAsync(`${HOST}/photo.jpg`, at); return at.uri; };
  const buttons: [string, () => void][] = [
    ["Open file", async () => open(await file())],
    ["Open web", () => open(`${HOST}/photo.jpg`)],
    ["Open big", () => open(`${HOST}/big.jpg`)],
    ["Open again", () => last && open(last.uri, { state: undefined, tools: ["crop"], cropRatio: "1:1", output: { maxWidth: 512 } })],
    ["Open missing", () => open(`${HOST}/missing.jpg`)],
  ];
  return <SafeAreaProvider><SafeAreaView style={styles.page}>
    <View style={styles.row}>{buttons.map(([label, press]) => <Pressable key={label} onPress={press} accessibilityRole="button" style={styles.button}><Text style={styles.word}>{label}</Text></Pressable>)}</View>
    <Text style={styles.said}>{`Result: ${said}`}</Text>
    {last && <Image source={{ uri: last.uri }} style={styles.picture} resizeMode="contain" />}
    {editor}
  </SafeAreaView></SafeAreaProvider>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#ffffff", padding: 16, gap: 12 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  button: { backgroundColor: "#0075de", borderRadius: 10, paddingHorizontal: 14, paddingVertical: 11 },
  word: { color: "#ffffff", fontWeight: "600" },
  said: { fontSize: 15, color: "#1d2733" },
  picture: { flex: 1 },
});
