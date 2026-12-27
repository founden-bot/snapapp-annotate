import { annotate, annotateScreen } from "snapapp-annotate";

const find = (selector) => document.querySelector(selector);
const thread = find("#thread"), text = find("#text"), pictures = find("#pictures"), problem = find("#problem");
const attached = []; // The addresses that go with the reply.

/** Sends the finished picture. The editor waits for it, and when it fails it stays open with everything that was drawn. */
async function upload({ blob }) {
  const answer = await fetch("/api/attachments/", { method: "POST", headers: { "content-type": blob.type }, body: blob });
  const body = await answer.json();
  if (!answer.ok) throw new Error(body.error);
  problem.hidden = true;
  attach(body.url);
}

function attach(url) {
  attached.push(url);
  const figure = document.createElement("figure"), image = document.createElement("img"), remove = document.createElement("button");
  image.src = url; image.alt = "Attached picture";
  remove.type = "button"; remove.textContent = "Remove";
  remove.onclick = () => { attached.splice(attached.indexOf(url), 1); figure.remove(); };
  figure.append(image, remove); pictures.append(figure);
}

const tell = (error) => { problem.textContent = error.message; problem.hidden = false; };

/** Opens the editor on a picture, or on a new screenshot. */
async function markUp(open) {
  problem.hidden = true;
  await open({ tool: "arrow", redactStyle: "solid", onSave: upload, onError: tell }).catch(tell);
}

// 1. A screenshot pasted into the reply, or a chosen file.
text.addEventListener("paste", (event) => {
  const picture = [...event.clipboardData.files].find((file) => file.type.startsWith("image/"));
  if (!picture) return; // Text is pasted as always.
  event.preventDefault();
  markUp((options) => annotate(picture, options));
});
find("#file").addEventListener("change", (event) => {
  const [picture] = event.target.files;
  if (picture) markUp((options) => annotate(picture, options));
  event.target.value = "";
});

// 2. A new screenshot of a window or tab.
find("#screen").addEventListener("click", () => markUp((options) => annotateScreen(options)));

// 3. The customer's own picture: the marks go into a new one, and theirs stays as it came.
thread.addEventListener("click", (event) => {
  if (event.target.matches(".mark")) markUp((options) => annotate(event.target.parentElement.querySelector("img").src, options));
});

find("#reply").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!text.value.trim() && !attached.length) return;
  const item = document.createElement("li"), name = document.createElement("b"), said = document.createElement("p");
  name.textContent = "You, support"; said.textContent = text.value; item.append(name, said);
  for (const url of attached.splice(0)) { const figure = document.createElement("figure"), image = document.createElement("img"); image.src = url; image.alt = "Marked screenshot"; figure.append(image); item.append(figure); }
  thread.append(item); text.value = ""; pictures.replaceChildren(); problem.hidden = true;
});
