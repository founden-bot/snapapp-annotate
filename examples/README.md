# Examples

Three small apps you can run as they are. Each has an upload route built into its `vite.config.js`, so the whole way works without a server of yours.

| Example | What it shows | Open in the browser |
| --- | --- | --- |
| [`react-upload`](react-upload) | A file field whose picture is annotated and redacted before it is uploaded | [StackBlitz](https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/react-upload) |
| [`uppy-react`](uppy-react) | Uppy's Dashboard with arrows, text, numbered steps and redaction behind its pencil | [StackBlitz](https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/uppy-react) |
| [`ckeditor5-react`](ckeditor5-react) | CKEditor 5 with an Edit image button: crop, annotate and redact without CKBox | [StackBlitz](https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/ckeditor5-react) |

```sh
git clone https://github.com/founden-bot/snapapp-annotate
cd snapapp-annotate/examples/ckeditor5-react
npm install
npm run dev
```

A bug report button that files issues in Jira, Linear or GitHub is a repository of its own: [self-hosted-bug-report-widget](https://github.com/founden-bot/self-hosted-bug-report-widget).
