-- Для базы, созданной до появления количества в карточке.
USE trvp_005;
ALTER TABLE passengers ADD COLUMN quantity INT NOT NULL DEFAULT 1 CHECK (quantity > 0) AFTER vehicle_type;
