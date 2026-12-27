# Changes

## 1.0.4

- `imageEditorRemoveStored`: a picture that came from your own store is also taken off it, through `server.remove`, when its new version takes its place.
- `FilePond:editimage`, an event on the field before a new version takes a picture's place.
- With snapapp-annotate 1.4.8, Escape in the editor no longer closes a pop-up that the field stands in.

## 1.0.2

- The script-tag file holds snapapp-annotate 1.4.5: on a phone the picture keeps its size and the words stay in sight while the keyboard is open, what is drawn with a finger ends where the finger left, and Safari no longer draws a frame around the picture after a click. With a bundler, `npm update snapapp-annotate` does the same.

## 1.0.1

- The script-tag file holds snapapp-annotate 1.4.2: dragging Redact along a line of text covers the whole line, where a thin cover only struck the words through. With a bundler, `npm update snapapp-annotate` does the same.

## 1.0.0

- The first version: a pencil on each picture in a FilePond 4 field, or an editor that opens as soon as a picture is added.
