-- The `campaign-files` bucket takes only the four picture types the app sends, no longer any `image/*`
-- (follow-up to 20261202160000_audit_2_campaign_files_limits.sql, from that pull request's review).
--   An SVG names itself a picture but can carry script, which runs when its file's link is opened directly. The app
--   never sends one: its uploads (portraits, sigils, place pictures, maps) are JPEG or PNG once shrunk, or JPEG, PNG,
--   WebP or GIF as they came (src/app/image.ts).
-- The bucket's settings only: no stored file or row is changed, moved or removed. A file already stored stays.

update storage.buckets
set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
where id = 'campaign-files';
