# slate-image-editor

Crop, rotate, annotate and safely redact images inside Slate and `slate-react` with [SnapApp Annotate](https://snapapp.im/annotate).

Live demo: [https://snapapp.im/annotate/slate](https://snapapp.im/annotate/slate)

## Install

```bash
npm install slate-image-editor
```

`slate-image-editor` installs `snapapp-annotate` beside itself and lists `react`, `slate` and `slate-react` as peer dependencies.

## Quick start

```tsx
import { useCallback, useMemo } from "react";
import { createEditor } from "slate";
import { Slate, Editable, withReact, type RenderElementProps } from "slate-react";
import { withHistory } from "slate-history";
import { withImageEditor, EditableImage } from "slate-image-editor";

export function Editor({ initialValue, upload }: { initialValue: any[]; upload: (f: File) => Promise<string> }) {
  const options = useMemo(() => ({ upload }), [upload]);
  const editor = useMemo(() => withImageEditor(withHistory(withReact(createEditor())), options), [options]);

  const renderElement = useCallback(
    (props: RenderElementProps) => {
      if ((props.element as any).type === "image") {
        return <EditableImage {...props} options={options} />;
      }
      return <p {...props.attributes}>{props.children}</p>;
    },
    [options],
  );

  return (
    <Slate editor={editor} initialValue={initialValue}>
      <Editable renderElement={renderElement} />
    </Slate>
  );
}
```

## Custom image renderer (`useImageEditor`)

Keep your existing Slate image component and attach a button or double-click handler with `useImageEditor`:

```tsx
import { useImageEditor } from "slate-image-editor";

function MyImage({ attributes, children, element }: RenderElementProps) {
  const { editImage, readOnly } = useImageEditor({ upload });
  return (
    <div {...attributes}>
      <div contentEditable={false}>
        <img src={element.url} onDoubleClick={() => editImage(element)} />
        {!readOnly && <button onClick={() => editImage(element)}>Edit</button>}
      </div>
      {children}
    </div>
  );
}
```

## Features

- **Drop-in `<EditableImage />` or `useImageEditor()` hook**: hover pencil button, double-click editing, and programmatic `editor.editImage(path)` support.
- **PathRef-safe updates**: tracks the edited image through `Editor.pathRef` so concurrent mutations never overwrite the wrong block.
- **Single undo step**: updates `url` (or `src`) and proportional `height` in one `Transforms.setNodes` call so `slate-history` undo reverts cleanly.
- **Irreversible redaction**: flattened pixels with original image cleared from memory.
- **Zero external requests**: runs 100% locally in the browser under strict CSP.

## License

The plugin is MIT. The editor in it is [SnapApp Annotate](https://snapapp.im/annotate), which is free in any product, commercial ones too, as long as its small SnapApp mark stays in the editor. The finished pictures never have a mark. A license removes it, paid once:

| License | For | Price |
| --- | --- | --- |
| One product | One website or app | $199 once |
| All your products | Every website and app your company makes, client work included | $499 once |
| Tools for developers | A component, template or kit that other developers build with | $1,490 once |

The key goes in this package's own options:

```js
{ editor: { licenseKey: "SA1…" } }
```

[Get a license](https://snapapp.im/annotate#license). Questions: hello@snapapp.im
