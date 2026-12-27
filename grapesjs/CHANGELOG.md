# Changelog

## 1.1.3

- The script-tag file holds snapapp-annotate 1.4.5: on a phone the picture keeps its size and the words stay in sight while the keyboard is open, what is drawn with a finger ends where the finger left, and Safari no longer draws a frame around the picture after a click. With a bundler, `npm update snapapp-annotate` does the same.

## 1.1.2

- The script-tag file holds snapapp-annotate 1.4.2: dragging Redact along a line of text covers the whole line, where a thin cover only struck the words through. With a bundler, `npm update snapapp-annotate` does the same.

## 1.1.1

- The source moved to the repository of SnapApp Annotate. No changes in the code.

## 1.1.0

- When a picture cannot be opened or uploaded, the editor says so in the user's language, in 24 languages. Before, that was in English.
- Done is switched off while the picture is being uploaded.

## 1.0.0

First release: an image editor in GrapesJS's own dialog, opened from an image's toolbar or with the command `image-editor`. Crop (also to a fixed shape), rotate, flip, text, arrows, boxes, pen, highlighter and redaction. The new picture goes through the Asset Manager's uploader when there is one. The original and the drawings stay changeable.
