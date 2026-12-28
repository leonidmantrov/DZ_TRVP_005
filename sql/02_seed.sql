USE trvp_005;
SET NAMES utf8mb4;
START TRANSACTION;
INSERT INTO destinations (name) VALUES
    ('Балтийск'), ('Усть-Луга'), ('Санкт-Петербург'), ('Калининград'), ('Выборг');

INSERT INTO ferries (name, vehicle_capacity, cargo_capacity) VALUES
    ('Нева', 6, 4),
    ('Онега', 12, 8),
    ('Ладога', 20, 12);
COMMIT;
