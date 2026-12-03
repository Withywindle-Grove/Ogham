-- Code audit of 2 December 2026, finding 2: the `campaign-files` bucket (portraits, sigils, place pictures, maps) gets
-- a size limit and takes pictures only, as the message and pack buckets have a size limit
-- (20261102120000_m5b_g4_messages.sql, 20261122160000_b14_pack_files.sql).
--   Size: 25 MiB, the app's own ceiling for a chosen picture (MAX_INPUT_BYTES, src/app/image.ts). A map that already
--   fits is sent as it came, so the 10 MB of the other buckets would refuse a map a GM can add today.
--   Types: image/* only. Every file the app writes here is a picture.
-- The bucket's settings only: no stored file or row is changed, moved or removed. A file already stored stays.

update storage.buckets
set file_size_limit = 26214400,
    allowed_mime_types = array['image/*']
where id = 'campaign-files';
