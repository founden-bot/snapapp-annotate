/**
 * react-native-image-markup: an image editor for React Native and Expo. https://snapapp.im/annotate/react-native
 * The editor is SnapApp Annotate, on a page of its own inside a WebView that loads nothing from the network.
 */
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type ComponentType, type ReactElement, type Ref } from "react";
import { KeyboardAvoidingView, Linking, Modal, StyleSheet, useColorScheme, View, type StyleProp, type ViewStyle } from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView as NativeWebView } from "react-native-webview";
import { fileOf } from "./file";
import PAGE from "./page-html";
import { readPicture } from "./read";
import type { AnnotationState, ImageMarkupHandle, ImageMarkupProps, MarkupOptions, MarkupResult, OpenMarkup } from "./types";
import { kindOf, split, TOOLS, type ToApp, type ToPage } from "./wire";

export type * from "./types";

/** An address of its own, so the page is a secure one (license keys are checked with the browser's own cryptography). Nothing is loaded from it. */
const HOME = "https://image-markup.invalid/";
interface Web { injectJavaScript(code: string): void }
interface WebMessage { nativeEvent: { data: string } }
// Its own types name the settings of every system at once, which newer React Native types turn into "never".
const WebView = NativeWebView as unknown as ComponentType<Record<string, unknown> & { ref?: Ref<Web> }>;
const themeOf = (asked: MarkupOptions["theme"], phone: string | null | undefined) => (asked && asked !== "auto" ? asked : phone === "dark" ? "dark" : "light");
const asError = (reason: unknown): Error => (reason instanceof Error ? reason : new Error(String(reason)));

/** The editor, as large as the space you give it. */
export const ImageMarkup = forwardRef<ImageMarkupHandle, ImageMarkupProps>(function ImageMarkup(props, ref) {
  const { image, style } = props, scheme = useColorScheme();
  const web = useRef<Web>(null), now = useRef(props), id = useRef(0), ready = useRef(false), picture = useRef<{ id: number; base64: string } | null>(null);
  const drawn = useRef<AnnotationState | null | undefined>(undefined), parts = useRef<string[]>([]), [life, setLife] = useState(0);
  now.current = props;
  // As it is when the editor opens: phones flip light and dark for a moment when an app goes to the background.
  const [theme] = useState<"light" | "dark">(() => themeOf(props.theme, scheme));

  const send = useCallback((message: ToPage) => web.current?.injectJavaScript(`window.markup(${JSON.stringify(message).replace(/[\u2028\u2029]/g, " ")});true;`), []);

  /** Gives the page the picture, once both are there. */
  const open = useCallback(() => {
    const has = picture.current;
    if (!has || !ready.current || has.id !== id.current) return;
    const { tools, tool, colors, color, size, redactStyle, cropRatios, cropRatio, state, language, strings, cancelButton, doneButton, licenseKey, output, look } = now.current, all = split(has.base64);
    const options: MarkupOptions = { tools: tools ?? TOOLS, tool, colors, color, size, redactStyle, cropRatios, cropRatio, state: drawn.current ?? state, language, strings, cancelButton, doneButton, licenseKey, output, look, theme };
    send({ t: "open", id: has.id, type: kindOf(has.base64), parts: all.length, options });
    all.forEach((data, at) => send({ t: "part", id: has.id, at, data }));
  }, [send, theme]);

  const key = typeof image === "string" ? image : image && "base64" in image ? image.base64 : image?.uri;
  useEffect(() => {
    const mine = ++id.current;
    picture.current = null;
    drawn.current = undefined;
    (async () => readPicture(now.current.image))().then((base64) => {
      if (mine !== id.current) return;
      picture.current = { id: mine, base64 };
      open();
    }, (reason) => { if (mine === id.current) now.current.onError?.(asError(reason), "opening"); });
  }, [key, open]);

  const heard = useCallback((event: WebMessage) => {
    let message: ToApp;
    try { message = JSON.parse(event.nativeEvent.data) as ToApp; } catch { return; }
    if (message.t === "ready") { ready.current = true; return open(); }
    if (message.id !== id.current) return;
    const { onDone, onCancel, onChange, onError } = now.current;
    if (message.t === "cancel") return onCancel?.();
    if (message.t === "change") { drawn.current = message.state; return onChange?.(message.state); }
    // A failed onDone has already been told, by the promise it came from.
    if (message.t === "failed") return message.saving ? undefined : onError?.(new Error(message.message), "opening");
    if (message.t === "part") { if (message.at === 0) parts.current = []; parts.current[message.at] = message.data; return; }
    if (message.t !== "save") return;
    const base64 = parts.current.slice(0, message.parts).join(""), type = message.type as MarkupResult["type"];
    parts.current = [];
    const uri = `data:${type};base64,${base64}`, result: MarkupResult = { uri, file: fileOf(uri, base64, type), base64, type, width: message.width, height: message.height, state: message.state };
    void (async () => onDone(result))().then(() => send({ t: "saved" }), (reason) => { send({ t: "saved", error: asError(reason).message || "failed" }); onError?.(asError(reason), "saving"); });
  }, [open, send]);

  /** Systems short of memory end a WebView's process. The editor then starts again with everything that was drawn. */
  const again = useCallback(() => { ready.current = false; setLife((count) => count + 1); }, []);
  /** The mark in the free editor is a link. It opens in the phone's browser; the page itself never goes anywhere. */
  const leave = useCallback(({ url }: { url: string }) => {
    if (url === HOME || url.startsWith("about:")) return true;
    if (url.startsWith("https://")) void Linking.openURL(url).catch(() => { /* a phone without a browser */ });
    return false;
  }, []);

  useImperativeHandle(ref, () => ({
    done: () => send({ t: "do", what: "done" }), undo: () => send({ t: "do", what: "undo" }), redo: () => send({ t: "do", what: "redo" }), clear: () => send({ t: "do", what: "clear" }),
  }), [send]);

  const source = useMemo(() => ({ html: PAGE, baseUrl: HOME }), []);
  const back = props.look?.background ?? (theme === "dark" ? "#12161c" : "#eef2f7");
  return <View style={[styles.fill, { backgroundColor: back }, style as StyleProp<ViewStyle>]}>
    <WebView
      key={life}
      ref={web}
      source={source}
      originWhitelist={["*"]}
      onMessage={heard}
      onShouldStartLoadWithRequest={leave}
      onContentProcessDidTerminate={again}
      onRenderProcessGone={again}
      style={[styles.fill, { backgroundColor: back }]}
      javaScriptEnabled
      cacheEnabled={false}
      domStorageEnabled={false}
      scrollEnabled={false}
      bounces={false}
      overScrollMode="never"
      setSupportMultipleWindows={false}
      setBuiltInZoomControls={false}
      textZoom={100}
      allowsLinkPreview={false}
      allowsBackForwardNavigationGestures={false}
      contentInsetAdjustmentBehavior="never"
      automaticallyAdjustContentInsets={false}
      hideKeyboardAccessoryView
      keyboardDisplayRequiresUserAction={false}
      nestedScrollEnabled
    />
  </View>;
});

function Screen({ panel, children }: { panel: string; children: ReactElement }) {
  const { top, bottom, left, right } = useSafeAreaInsets();
  return <View style={[styles.fill, { backgroundColor: panel, paddingTop: top, paddingBottom: bottom, paddingLeft: left, paddingRight: right }]}>
    <KeyboardAvoidingView style={styles.fill} behavior="padding" keyboardVerticalOffset={top}>{children}</KeyboardAvoidingView>
  </View>;
}

interface Job { image: ImageMarkupProps["image"]; options: NonNullable<Parameters<OpenMarkup>[1]>; resolve(result: MarkupResult | null): void; reject(error: Error): void }

/**
 * The editor over the whole screen, from any press: `const [markup, editor] = useImageMarkup()`. Put `editor` anywhere in
 * what your component draws, then `const result = await markup(photo.uri)`. Options given here hold for every picture.
 */
export function useImageMarkup(defaults: MarkupOptions = {}): [OpenMarkup, ReactElement] {
  const [job, setJob] = useState<Job | null>(null), base = useRef(defaults), open = useRef<Job | null>(null), scheme = useColorScheme();
  base.current = defaults;
  const markup = useCallback<OpenMarkup>((image, options = {}) => new Promise((resolve, reject) => {
    open.current?.resolve(null);
    setJob((open.current = { image, options: { ...base.current, ...options }, resolve, reject }));
  }), []);
  useEffect(() => () => { open.current?.resolve(null); open.current = null; }, []);

  const close = (done: (job: Job) => void) => { if (!job) return; if (open.current === job) open.current = null; setJob(null); done(job); };
  const cancel = () => close((it) => it.resolve(null)), { onDone, ...options } = job?.options ?? {};
  const editor = <Modal visible={Boolean(job)} animationType="slide" presentationStyle="fullScreen" onRequestClose={cancel} supportedOrientations={["portrait", "landscape"]}>
    {job && <SafeAreaProvider><Screen panel={options.look?.panel ?? (themeOf(options.theme, scheme) === "dark" ? "#1d232c" : "#ffffff")}>
      <ImageMarkup
        {...options}
        image={job.image}
        onDone={async (result) => { await onDone?.(result); close((it) => it.resolve(result)); }}
        onCancel={cancel}
        // A picture that cannot be opened ends it; a failed upload does not: the user can press Done again.
        onError={(error, during) => { if (during === "opening") close((it) => it.reject(error)); }}
      />
    </Screen></SafeAreaProvider>}
  </Modal>;
  return [markup, editor];
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
