/** A report with photos: take or choose one, mark it up, press it again to change the marks. */
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Alert, FlatList, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { useImageMarkup, type MarkupResult } from "react-native-image-markup";

/** The original stays beside the finished picture, so the marks can still be moved. Send only `result` to other people: it is the one where covered parts are gone. */
interface Photo { id: number; original: string; result: MarkupResult }

export default function App() {
  const [markup, editor] = useImageMarkup();
  const [photos, setPhotos] = useState<Photo[]>([]);

  async function add(from: "camera" | "library") {
    if (from === "camera" && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return;
    const picked = from === "camera" ? await ImagePicker.launchCameraAsync() : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"] });
    const original = picked.assets?.[0]?.uri;
    if (!original) return;
    try {
      const result = await markup(original);
      if (result) setPhotos((all) => [...all, { id: Date.now(), original, result }]);
    } catch (error) { Alert.alert("This photo could not be opened", (error as Error).message); }
  }

  async function change(photo: Photo) {
    const result = await markup(photo.original, { state: photo.result.state });
    if (result) setPhotos((all) => all.map((one) => (one.id === photo.id ? { ...one, result } : one)));
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.page}>
        <Text style={styles.title}>Photo report</Text>
        <FlatList
          data={photos}
          keyExtractor={(photo) => String(photo.id)}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<Text style={styles.empty}>No photos yet.</Text>}
          renderItem={({ item }) => (
            <Pressable onPress={() => change(item)} accessibilityRole="button" accessibilityLabel="Change the marks on this photo">
              <Image source={{ uri: item.result.uri }} style={[styles.photo, { aspectRatio: item.result.width / item.result.height }]} />
            </Pressable>
          )}
        />
        <View style={styles.row}>
          <Pressable style={styles.button} onPress={() => add("camera")} accessibilityRole="button"><Text style={styles.word}>Take a photo</Text></Pressable>
          <Pressable style={styles.button} onPress={() => add("library")} accessibilityRole="button"><Text style={styles.word}>Choose a photo</Text></Pressable>
        </View>
        {editor}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#f5f7fa" },
  title: { fontSize: 28, fontWeight: "700", color: "#0b1320", padding: 20, paddingBottom: 8 },
  list: { padding: 20, gap: 16 },
  empty: { fontSize: 16, color: "#5a6675" },
  photo: { width: "100%", borderRadius: 14 },
  row: { flexDirection: "row", gap: 12, padding: 20 },
  button: { flex: 1, minHeight: 50, borderRadius: 14, backgroundColor: "#0075de", alignItems: "center", justifyContent: "center" },
  word: { color: "#ffffff", fontSize: 16, fontWeight: "600" },
});
