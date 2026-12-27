# Examples

Twelve small apps you can run as they are. Each web app made with Vite has an upload route built into its `vite.config.js`, so the whole way works without a server of yours.

| Example | What it shows | Open in the browser |
| --- | --- | --- |
| [`helpdesk-ticket`](helpdesk-ticket) | A help desk ticket: paste a screenshot into a reply, take one, or mark up the customer's own picture and cover what is private. No framework | [StackBlitz](https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/helpdesk-ticket) |
| [`react-upload`](react-upload) | A file field whose picture is annotated and redacted before it is uploaded | [StackBlitz](https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/react-upload) |
| [`bug-report-qa`](bug-report-qa) | Self-hosted QA bug report widget with arrows, 1-2-3 steps, solid PII redaction, and Jira/Linear/GitHub Markdown | [StackBlitz](https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/bug-report-qa) |
| [`grapesjs-studio`](grapesjs-studio) | GrapesJS page & newsletter builder with in-canvas image annotation (`grapesjs-image-editor`, replaces archived TOAST UI) | [StackBlitz](https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/grapesjs-studio) |
| [`quill-react`](quill-react) | Quill 2 rich-text editor with hover pencil button, single-step undo and redaction (`quill-image-editor`) | [StackBlitz](https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/quill-react) |
| [`filepond-react`](filepond-react) | FilePond 4 upload field with pre-upload crop, arrows, steps and safe redaction (`filepond-image-editor`) | [StackBlitz](https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/filepond-react) |
| [`tiptap-react`](tiptap-react) | Tiptap 3 rich-text editor with double-click in-place image annotation and redaction (`tiptap-image-editor`) | [StackBlitz](https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/tiptap-react) |
| [`uppy-react`](uppy-react) | Uppy's Dashboard with arrows, text, numbered steps and redaction behind its pencil | [StackBlitz](https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/uppy-react) |
| [`ckeditor5-react`](ckeditor5-react) | CKEditor 5 with an Edit image button: crop, annotate and redact without CKBox | [StackBlitz](https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/ckeditor5-react) |
| [`toast-ui-editor-react`](toast-ui-editor-react) | TOAST UI Editor (archived) in React 19 without its React 17 wrapper; a pasted screenshot opens for arrows, steps and redaction before it is uploaded | [StackBlitz](https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/toast-ui-editor-react) |
| [`angular-photos`](angular-photos) | A problem report in Angular 22: choose or paste a picture or take one of a window, mark it up, change the marks later (`ngx-image-markup`) | [StackBlitz](https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/angular-photos) |
| [`expo-photos`](expo-photos) | A photo report for iOS, Android and web in Expo: take or choose a photo, mark it up, change the marks later (`react-native-image-markup`). `npx expo start`, then open it in Expo Go | [Expo Snack](https://snack.expo.dev/?name=Photo+report&platform=web&supportedPlatforms=ios%2Candroid%2Cweb&dependencies=react-native-image-markup%2Creact-native-webview%2Creact-native-safe-area-context%2Cexpo-image-picker&files=%7B%22App.tsx%22%3A%7B%22type%22%3A%22CODE%22%2C%22url%22%3A%22https%3A%2F%2Fraw.githubusercontent.com%2Ffounden-bot%2Fsnapapp-annotate%2Fmain%2Fexamples%2Fexpo-photos%2FApp.tsx%22%7D%7D) |

```sh
git clone https://github.com/founden-bot/snapapp-annotate
cd snapapp-annotate/examples/grapesjs-studio
npm install
npm run dev
```

A ready-made bug report button that files issues in Jira, Linear or GitHub is a repository of its own: [self-hosted-bug-report-widget](https://github.com/founden-bot/self-hosted-bug-report-widget).
