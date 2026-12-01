-- Migration 245: Numbers becomes a 10-card pack (Franklin, 2026-12-01)
-- Was: 4 Common / 2 Uncommon / 1 Wild / 1 Guaranteed Rare+  (= 8)
-- Now: 5 Common / 2 Uncommon / 2 Wild / 1 Guaranteed Rare+  (= 10)
-- Client mirror: sets/numbers.js pack slots. Holo table untouched.

update cps.card_sets
set pack = jsonb_set(
  pack,
  '{slots}',
  '[{"count": 5, "label": "Common", "odds": {"common": 100}}, {"count": 2, "label": "Uncommon", "odds": {"uncommon": 100}}, {"count": 2, "label": "Wild card", "odds": {"common": 55, "uncommon": 30, "rare": 12, "epic": 3}}, {"count": 1, "label": "Rare or better (guaranteed)", "odds": {"rare": 81.8, "epic": 14, "legendary": 4, "chase": 0.2}}]'::jsonb
)
where id = 'numbers';
