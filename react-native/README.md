# react-native-image-markup

An image editor for **React Native** and **Expo**. People draw arrows, boxes and text on a photo, number the steps, crop, rotate and cover what is private, and your app gets the finished picture back.

- iOS, Android and web, from one component
- No native code of its own: works in Expo Go, and no pod or Gradle work beyond `react-native-webview` and `react-native-safe-area-context`
- Works offline. The editor is inside the package and loads nothing from the network
- Follows the phone's light and dark mode, in 24 languages

![The editor on an iPhone: numbered steps, an arrow, words and a covered address on a photo, and the same photo while typing](https://raw.githubusercontent.com/founden-bot/snapapp-annotate/main/react-native/images/iphone-pair.png)

Try it: [the editor in your browser](https://snapapp.im/annotate/react-native), or [a complete example app in Expo Snack](https://snack.expo.dev/?name=Photo+report&platform=web&supportedPlatforms=ios%2Candroid%2Cweb&dependencies=react-native-image-markup%2Creact-native-webview%2Creact-native-safe-area-context%2Cexpo-image-picker&files=%7B%22App.tsx%22%3A%7B%22type%22%3A%22CODE%22%2C%22url%22%3A%22https%3A%2F%2Fraw.githubusercontent.com%2Ffounden-bot%2Fsnapapp-annotate%2Fmain%2Fexamples%2Fexpo-photos%2FApp.tsx%22%7D%7D), where you can change the code and see it run.

## Install

Expo:

```sh
npx expo install react-native-image-markup react-native-webview react-native-safe-area-context
```

React Native without Expo:

```sh
npm install react-native-image-markup react-native-webview react-native-safe-area-context
cd ios && pod install
```

## Open it on a photo

```tsx
import { Button, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { useImageMarkup } from "react-native-image-markup";

export function AddPhoto({ onPhoto }: { onPhoto: (uri: string) => void }) {
  const [markup, editor] = useImageMarkup();

  async function pick() {
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"] });
    if (picked.canceled) return;
    const result = await markup(picked.assets[0].uri);
    if (result) onPhoto(result.uri);
  }

  return (
    <View>
      <Button title="Add a photo" onPress={pick} />
      {editor}
    </View>
  );
}
```

`markup(image)` opens the editor over the whole screen. It answers with the finished picture, or with `null` when the user cancels. Put `editor` anywhere in what your component draws: it shows nothing until the editor opens.

The picture can be a file, content or web address (what an image picker or a camera gives you), a `data:` address, or `{ base64 }`. A picture built into the app with `require()` has no address of its own in an Android release build: give that one as `{ base64 }`.

## What you get back

| Field | What it is |
| --- | --- |
| `uri` | A `data:` address, to show it: `<Image source={{ uri: result.uri }} />` |
| `file` | The same picture as a file, to upload it with `FormData` |
| `base64` | The same picture without the `data:` part, to write to a file |
| `type` | `image/png`, `image/jpeg` or `image/webp` |
| `width`, `height` | Pixels of the finished picture |
| `state` | What was drawn, as plain JSON. Give it back as `state`, with the original picture, to change the marks later |

Upload it:

```ts
const form = new FormData();
form.append("photo", result.file);
await fetch("https://your-server.com/photos", { method: "POST", body: form });
```

`result.file` works with Expo's `fetch` and with React Native's own. The usual `{ uri, name, type }` fails in Expo's, with "Unsupported FormDataPart implementation".

Or write it to a file with `expo-file-system`:

```ts
import { File, Paths } from "expo-file-system";

const file = new File(Paths.cache, "photo.jpg");
await file.write(result.base64, { encoding: "base64" });
```

To keep the editor open while you upload, and to let the user try again when that fails, do it in `onDone`:

```ts
await markup(photo.uri, { onDone: async (result) => { await upload(result); } });
```

## A profile picture

```ts
const result = await markup(photo.uri, {
  tools: ["crop"],
  cropRatio: "1:1",
  output: { type: "image/jpeg", quality: 0.85, maxWidth: 512 },
});
```

## In a screen of your own

`<ImageMarkup />` is the same editor as a component. It fills the space you give it.

```tsx
import { ImageMarkup } from "react-native-image-markup";

<ImageMarkup
  image={photo.uri}
  onDone={async (result) => { await upload(result); navigation.goBack(); }}
  onCancel={() => navigation.goBack()}
  onError={(error, during) => console.warn(during, error.message)}
/>
```

With a `ref` your own header can press its buttons: `done()`, `undo()`, `redo()` and `clear()`. Hide the editor's own with `cancelButton: false` and `doneButton: false`.

## Options

They go in `useImageMarkup(options)` for every picture, in `markup(image, options)` for one, or on `<ImageMarkup />`.

| Option | What it does | Default |
| --- | --- | --- |
| `tools` | The tools to offer, in this order: `select`, `arrow`, `text`, `box`, `step`, `redact`, `crop`, `pen`, `highlight`, `ellipse`, `line`, `spotlight` | all of them |
| `tool` | The tool that is ready at the start | the first drawing tool |
| `colors`, `color` | The colors to offer, and the one that is ready | eight colors, red |
| `size` | Line and letter size at the start, 1 to 4 | `3` |
| `redactStyle` | `"solid"`, `"mosaic"` or `"blur"`. All three are equally safe: the pixels underneath are gone | `"solid"` |
| `cropRatios` | The shapes offered while cropping. `[]` offers none | `["1:1", "4:3", "16:9"]` |
| `cropRatio` | The one shape every finished picture gets, such as `"1:1"` | any |
| `state` | Drawings to open with, from an earlier result | none |
| `output` | `type`, `quality` (0 to 1), `maxWidth` and `maxHeight` of the finished picture | a JPEG stays a JPEG, everything else becomes a PNG |
| `language`, `strings` | The language of the buttons, or your own words for them | the phone's language |
| `theme` | `"light"`, `"dark"` or `"auto"` | `"auto"` |
| `look` | The editor's own colors and corners: `accent`, `accentText`, `background`, `panel`, `text`, `radius`, `font` | |
| `cancelButton`, `doneButton` | `false` hides it | `true` |
| `licenseKey` | Removes the SnapApp mark | |

## Good to know

- The editor is a page inside a WebView, not native views. That is why it needs no native module and looks the same on every phone.
- The page has no network access of its own. Pictures stay on the phone until your app sends them.
- Phones short of memory sometimes close a WebView. The editor then opens again by itself with everything that was drawn.
- React Native 0.74 or later, on the new and the old architecture. Tested on Android 14 and 16 and on iOS 26 with a real build of every change.

## Compared

Photo editors for React Native, with prices as their makers showed them on December 27, 2026. We make the last one.

| Editor | Made for | Price |
| --- | --- | --- |
| Pintura | Photo editing with filters and stickers, also in a WebView | €749 a year per developer |
| IMG.LY CreativeEditor SDK | A full design tool with templates | From their sales team |
| react-native-photo-editor, @baronha/react-native-photo-editor | Native photo editing. Last releases in February 2022 and January 2023 | Free |
| react-native-image-markup | Marking up, cropping and covering photos. No filters or stickers | Free with a mark, or $199 once per app |

[All ten we looked at](https://snapapp.im/blog/react-native-image-annotation-photo-editor-libraries)

## License

The component is MIT. The editor in it is [SnapApp Annotate](https://snapapp.im/annotate), which is free in any app, commercial ones too, as long as its small SnapApp mark stays in the editor. The finished pictures never have a mark. A license removes it, paid once:

| License | For | Price |
| --- | --- | --- |
| One product | One app, on iOS, Android and web | $199 once |
| All your products | Every app and website your company makes, client work included | $499 once |
| Tools for developers | A component, template or kit that other developers build with | $1,490 once |

```ts
const [markup, editor] = useImageMarkup({ licenseKey: "SA1…" });
```

[Get a license](https://snapapp.im/annotate#license). Questions: hello@snapapp.im
