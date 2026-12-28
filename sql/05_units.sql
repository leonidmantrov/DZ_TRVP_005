CREATE TABLE shipment_units (
  seq BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  id CHAR(36) NOT NULL UNIQUE,
  passenger_id CHAR(36) NOT NULL,
  INDEX (passenger_id, seq),
  FOREIGN KEY (passenger_id) REFERENCES passengers(id) ON DELETE CASCADE
) ENGINE=InnoDB;
