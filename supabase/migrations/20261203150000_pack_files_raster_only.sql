-- The `pack-files` bucket (the pictures of a pack's maps) takes only the four picture types the app sends
-- (issue #441; the same four as `campaign-files`, 20261202170000_campaign_files_raster_only.sql).
--   An SVG names itself a picture but can carry script, which runs when its file's link is opened directly. The app
--   never sends one: a pack's map goes through `shrinkMap` (src/app/image.ts), which gives JPEG or PNG once shrunk, or
--   JPEG, PNG, WebP or GIF as it came.
-- The bucket's settings only, its size limit as it was: no stored file or row is changed, moved or removed. A file
-- already stored stays.

update storage.buckets
set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
where id = 'pack-files';
