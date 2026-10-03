# Illustrated demo catalog

Three original AI-assisted short stories were added for UI and audio testing, alongside the existing river story. Each new story has one complete short chapter, with real locally generated MaiAnh audio. They are samples, not full-length licensed novels.

## Cover administration

Open http://127.0.0.1:3000/admin, expand a story, choose an image, then click **Lưu ảnh minh hoạ**. Only ADMIN can upload. JPG/PNG/WebP up to 8 MB and at least 320×180 pixels are decoded, stripped of metadata and normalized to 1200×675 WebP. SVG and animated images are rejected. Local save and cloud sync are reported separately; use **Đồng bộ lại** after a sync failure. An unpublished cloud story must first be published with the existing site:publish bridge.

Images are stored in local storage and the Site R2 bucket with content-derived names. Changing an image updates catalog metadata without republishing the website. Source artwork and optimized copies are in `content/demo/covers/`.

## Generation

Built-in image_gen was used; no external stock images or third-party story covers were copied. Exact prompts:

### river

Original Vietnamese audiobook cover illustration, wide landscape 16:9. A young ferryman holding a glowing amber lantern beside a wooden boat on a misty Vietnamese river at twilight, distant village lights reflected on water. Atmospheric painterly anime-inspired cinematic illustration, richly detailed, deep teal and warm golden light, compelling storytelling composition. No text, no logos, no watermark.

### dragon

Original fantasy audiobook cover, landscape 16:9. A young Vietnamese female apprentice in jade robes facing a small luminous white dragon among floating mountains and ancient temple ruins above clouds. Dynamic cinematic illustrated fantasy, intricate hand-painted anime-inspired artwork, emerald and gold palette, dramatic magical light. No text, no logos, no watermark.

### clock

Original mystery audiobook cover, landscape 16:9. A Vietnamese woman watchmaker examining a glowing antique pocket watch in a rain-soaked old Hanoi street at midnight, mysterious silhouette beneath an umbrella far away. Cinematic painterly anime-inspired illustration, detailed architecture, indigo and amber lighting, atmospheric suspense, no horror gore. No text, no logos, no watermark.

### forest

Original adventure audiobook cover, landscape 16:9. A young Vietnamese ranger with a cloak and a small red fox discovering a huge luminous ancient tree in an enchanted forest, fireflies and giant roots, tiny ruined stone gate. Rich cinematic illustrated fantasy, painterly anime-inspired artwork, emerald foliage and luminous turquoise with warm orange accents, dramatic depth. No text, no logos, no watermark.

## Validation

2026-10-03: 28 unit/database tests passed, 2 optional integration tests skipped; local and Site typecheck/lint/build passed. Verified unauthenticated upload rejection, CSRF rejection, corrupt raster rejection, all 4 local/public covers and audio range responses. Browser verified upload preview/save/cloud success, accent-insensitive search, new-story playback and mobile two-column layout. Existing hero markup preserved.

