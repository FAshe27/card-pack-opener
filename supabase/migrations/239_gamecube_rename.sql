-- Migration 239: rename the GameCube set to "Nintendo GameCube" and its pack
-- to "Nintendo GameCube Pack" (matching the "Nintendo 64" naming convention),
-- at Franklin's request, 2026-11-29.
update cps.card_sets set name = 'Nintendo GameCube', pack = jsonb_set(pack, '{name}', '"Nintendo GameCube Pack"'), updated_at = now() where id = 'gamecube';
