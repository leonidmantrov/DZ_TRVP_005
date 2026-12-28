USE trvp_005;
SET NAMES utf8mb4;

CREATE TABLE destinations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    CHECK (CHAR_LENGTH(TRIM(name)) > 0)
) ENGINE=InnoDB;

CREATE TABLE ferries (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    vehicle_capacity INT NOT NULL CHECK (vehicle_capacity >= 0),
    cargo_capacity INT NOT NULL CHECK (cargo_capacity >= 0),
    CHECK (CHAR_LENGTH(TRIM(name)) > 0),
    CHECK (vehicle_capacity > 0 OR cargo_capacity > 0)
) ENGINE=InnoDB;

CREATE TABLE trips (
    record_no INT UNSIGNED NOT NULL AUTO_INCREMENT UNIQUE,
    id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
    destination_id INT NOT NULL,
    ferry_id INT NOT NULL,
    FOREIGN KEY (destination_id) REFERENCES destinations(id),
    FOREIGN KEY (ferry_id) REFERENCES ferries(id)
) ENGINE=InnoDB;

CREATE TABLE passengers (
    record_no INT UNSIGNED NOT NULL AUTO_INCREMENT UNIQUE,
    id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
    name VARCHAR(100) NOT NULL,
    type ENUM('cargo','vehicle') NOT NULL,
    vehicle_type ENUM('car','truck','tractor') DEFAULT NULL,
    revision INT UNSIGNED NOT NULL DEFAULT 1,
    quantity INT NOT NULL DEFAULT 1 CHECK (quantity > 0),
    trip_id CHAR(36) NOT NULL,
    FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE CASCADE,
    CHECK (CHAR_LENGTH(TRIM(name)) > 0),
    CONSTRAINT valid_vehicle_type CHECK (
        (type = 'cargo' AND vehicle_type IS NULL) OR
        (type = 'vehicle' AND vehicle_type IS NOT NULL AND vehicle_type IN ('car','truck','tractor'))
    )
) ENGINE=InnoDB;
CREATE TABLE shipment_units (
  seq BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  id CHAR(36) NOT NULL UNIQUE,
  passenger_id CHAR(36) NOT NULL,
  INDEX (passenger_id, seq),
  FOREIGN KEY (passenger_id) REFERENCES passengers(id) ON DELETE CASCADE
) ENGINE=InnoDB;


