---
"@idcr/ui": patch
"@idcr/admin": patch
"@idcr/web": patch
---

Fix Escape in a select or menu inside a dialog closing the dialog and leaving the page unclickable: the Radix overlays in `@idcr/ui` now share one dismissable layer.
