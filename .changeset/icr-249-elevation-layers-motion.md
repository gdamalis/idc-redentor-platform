---
"@idcr/ui": minor
"@idcr/web": patch
"@idcr/admin": patch
---

Add named shadow levels (`shadow-card`, `shadow-raised`, `shadow-overlay`), named stacking layers
(`z-base` to `z-toast`) and motion duration and easing tokens, with matching `ELEVATIONS`, `Z_LAYERS`
and `MOTION_DURATIONS` exports. The shared base styles now remove CSS animation and transition time
for visitors whose device asks to reduce motion (loading spinners keep turning), and `cn()` merges
the new shadow and layer names correctly.
