# Changelog

## 1.0.2

- The README says what a license costs and which one you need. The code is unchanged.

## 1.0.1

Works when the Dashboard is added after the plugin, as Uppy's own `<Dashboard>` components for React, Vue and Svelte do. Before, such a page stopped with "plugin.mount is not a function". The pencil also comes back when the Dashboard is removed and added again.

## 1.0.0

First release. Native Uppy editor plugin (`type = "editor"`) for Uppy 4, 5 and 6 with Dashboard pencil button integration, sequential `openOnAdd` mode, non-destructive re-editing (cleared after redaction), and `edit(fileId)` API.
