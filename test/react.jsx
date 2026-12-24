import { createRef, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Annotator } from "snapapp-annotate/react";

const root = createRoot(document.querySelector("#react")), image = window.picture();
window.held = createRef();
window.show = (options) => root.render(options && <StrictMode><Annotator ref={window.held} image={image} style={{ height: 500 }} {...options} onSave={(result) => { window.reactSaved = result.width; }} /></StrictMode>);
window.reactReady = true;
