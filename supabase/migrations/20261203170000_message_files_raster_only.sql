-- The `message-files` bucket (the pictures a GM attaches to messages) takes only the four picture types the app sends
-- (issue #454; the same four as `campaign-files`, 20261202170000, and `pack-files`, 20261203150000).
--   An SVG names itself a picture but can carry script, which runs when its file's link is opened directly. The app
--   never sends one: a message's picture goes through `messagePicture` (src/app/image.ts), which sends JPEG, PNG, WebP
--   and GIF as they came and redraws any other picture as JPEG.
-- The bucket's settings only, its size limit as it was: no stored file or row is changed, moved or removed. A file
-- already stored stays.

update storage.buckets
set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
where id = 'message-files';
