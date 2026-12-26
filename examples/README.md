# Examples

Five small apps you can run as they are. Each has an upload route built into its `vite.config.js`, so the whole way works without a server of yours.

| Example | What it shows | Open in the browser |
| --- | --- | --- |
| [`react-upload`](react-upload) | A file field whose picture is annotated and redacted before it is uploaded | [StackBlitz](https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/react-upload) |
| [`bug-report-qa`](bug-report-qa) | Self-hosted QA bug report widget with arrows, 1-2-3 steps, solid PII redaction, and Jira/Linear/GitHub Markdown | [StackBlitz](https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/bug-report-qa) |
| [`tiptap-react`](tiptap-react) | Tiptap 3 rich-text editor with double-click in-place image annotation and redaction (`tiptap-image-editor`) | [StackBlitz](https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/tiptap-react) |
| [`uppy-react`](uppy-react) | Uppy's Dashboard with arrows, text, numbered steps and redaction behind its pencil | [StackBlitz](https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/uppy-react) |
| [`ckeditor5-react`](ckeditor5-react) | CKEditor 5 with an Edit image button: crop, annotate and redact without CKBox | [StackBlitz](https://stackblitz.com/github/founden-bot/snapapp-annotate/tree/main/examples/ckeditor5-react) |

```sh
git clone https://github.com/founden-bot/snapapp-annotate
cd snapapp-annotate/examples/bug-report-qa
npm install
npm run dev
```

A ready-made bug report button that files issues in Jira, Linear or GitHub is a repository of its own: [self-hosted-bug-report-widget](https://github.com/founden-bot/self-hosted-bug-report-widget).
