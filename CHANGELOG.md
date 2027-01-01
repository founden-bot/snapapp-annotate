# Changes

## ASP.NET Core Tag Helper 1.0.0 (1 January 2027)

- Review a screenshot before it reaches an MVC controller or Razor Page. The form sends the rendered PNG to its existing `IFormFile` property. [Examples](aspnet/README.md)

## 1.5.0 (1 January 2027)

- Load `dist/field.js` and add `data-annotate-attachments` to an existing Trix or Lexxy editor to review pasted, dropped or selected screenshots before upload. Done inserts the rendered image through the usual upload handler. Cancel sends nothing. Supports PNG, JPEG and WebP.

## 1.4.9

- One script for ordinary HTML forms, whatever renders them (Spring Boot, ASP.NET MVC, PHP, Go): `dist/field.js` puts the editor on every `<input type="file" data-image-annotation>`, and the form sends the finished picture like any other file. No change to the editor.

## 1.4.8

- Escape in the editor over a page no longer reaches that page. A window that the editor was opened from, such as a form in a pop-up, used to close with it.

## 1.4.7

- The types load in projects with `"moduleResolution": "node16"` or `"nodenext"`. No change to the editor.

## 1.4.6

- Added a clear tooltip on the free-edition editor mark pointing to the one-time commercial license page, plus links to the Interactive 6-Stack Playground and 1-page Security & Procurement Brief PDF.

## 1.4.5

- What is drawn with a finger ends where the finger left the screen. On a busy phone the browser leaves out the last movements, and an arrow could stop short.

## 1.4.4

- When a phone's keyboard opens and takes a part of the editor, the picture keeps its size and moves so that the words being typed stay in sight. It used to shrink to the room that was left.

## 1.4.3

- Safari no longer draws the keyboard's focus frame around the picture after a click or a tap. People who use the keys still see it.

## 1.4.2

- Dragging Redact along a line of text covers the whole line. A cover drawn thinner than a line of text only struck the words through, and they could still be read. Its handles can still make a cover smaller.

## 1.4.1

- The README and AGENTS.md name the packages that open the editor inside Tiptap, Quill, FilePond and GrapesJS. The editor itself is the same as 1.4.0.

## 1.4.0

- `onSave` can return a promise, such as an upload. The editor waits for it with Done switched off. When it fails, the editor stays open with everything in it and says that the picture was not saved, in the user's language. `annotate()` closes only after the picture is saved.
- A picture that cannot be opened says so in the editor. `annotate()` rejects with the reason once the user has closed it, instead of closing at once.
- New labels for your own words: `strings.saveError` and `strings.openError`.

## 1.3.0

- Crop to a shape: 1:1, 4:3 and 16:9 beside Crop. `cropRatios` sets which ones are offered.
- `cropRatio` gives every finished picture one shape, such as `"1:1"` for a profile picture. The element takes it as `crop-ratio`.

## 1.2.0

- Rotate a quarter turn, and flip left to right: two buttons that appear once Crop is chosen, and `rotate()` and `flip()` in code. What is drawn turns with the picture, and `state` remembers how it was turned.

## 1.1.0

- A Vue 3 component: `import { Annotator } from "snapapp-annotate/vue"`.
- The editor keeps the random numbers of at most 400 covered areas in memory.

## 1.0.0

First release: arrow, line, box, ellipse, pen, highlight, text, step numbers, redaction, spotlight and crop; pictures of the screen; JavaScript, React and web component; 23 languages.
