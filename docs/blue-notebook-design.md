# Blue exploration notebook (2026-12-09)

User selected concept 03 (exploration notebook) with a blue palette, extending it across all pages. Homepage actions and existing account, assessment, grading and file-management behavior are preserved.

- Theme: `app/notebook-theme.css`, imported after the existing global styles.
- Shared page title: `app/notebook-heading.tsx`.
- Illustrations: `/illustrations/math-friends.webp` (1000 × 667), `/illustrations/fox-guide.webp` (400 × 400), `/illustrations/owl-guide.webp` (400 × 400).
- These original illustrations were created with the built-in image generation tool, using the approved concept image as a style reference. No paid AI API is added to the app.
- Prompt set: warm storybook sticker illustration, orange fox with blue backpack and scarf, cream cat with blue magnifying glass, brown owl on blue notebook, subtle pencil texture, genuine transparent background. The hero groups all three around math stationery; the two companion assets isolate the fox with pencil and owl with notebook. No UI text is baked into images.
- Optimized WebP files retain alpha. Original PNGs remain in the Codex generated-images folder; the deployable files are tracked in Git under `public/illustrations/`.
- Decorative images have empty alternative text. All navigation, headlines and actions remain semantic HTML; reduced-motion and print styles are included. Charts/status colors and plain answer paper are preserved.
