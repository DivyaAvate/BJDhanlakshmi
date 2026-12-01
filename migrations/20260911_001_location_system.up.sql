-- Migration: 20260911_001_location_system.up.sql
-- Description: Create locations, bsm_locations tables, seed 134 master locations, and add nullable location_id to retailers and coupons.
-- Environment: Local MySQL 8.0 / Production Safe Additive Migration

-- 1. Create locations master table
CREATE TABLE IF NOT EXISTS `locations` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `location_name` VARCHAR(150) NOT NULL,
  `base_name` VARCHAR(100) NOT NULL,
  `status` ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  `display_order` INT NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_location_name` (`location_name`),
  KEY `idx_locations_status` (`status`),
  KEY `idx_locations_order` (`display_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 2. Seed 134 authoritative locations with deterministic upsert
INSERT INTO `locations` (`id`, `location_name`, `base_name`, `status`, `display_order`)
VALUES
  (1, 'Barshi 1', 'Barshi', 'active', 1),
  (2, 'Barshi 2', 'Barshi', 'active', 2),
  (3, 'Osmanabad 1', 'Osmanabad', 'active', 3),
  (4, 'Osmanabad 2', 'Osmanabad', 'active', 4),
  (5, 'Satara 1', 'Satara', 'active', 5),
  (6, 'Satara 2', 'Satara', 'active', 6),
  (7, 'Satara 3', 'Satara', 'active', 7),
  (8, 'Satara 4', 'Satara', 'active', 8),
  (9, 'Karad 1', 'Karad', 'active', 9),
  (10, 'Karad 2', 'Karad', 'active', 10),
  (11, 'Karad 3', 'Karad', 'active', 11),
  (12, 'Chiplun 1', 'Chiplun', 'active', 12),
  (13, 'Chiplun 2', 'Chiplun', 'active', 13),
  (14, 'Ratnagiri 1', 'Ratnagiri', 'active', 14),
  (15, 'Ratnagiri 2', 'Ratnagiri', 'active', 15),
  (16, 'Pandharpur 1', 'Pandharpur', 'active', 16),
  (17, 'Pandharpur 2', 'Pandharpur', 'active', 17),
  (18, 'Latur 1', 'Latur', 'active', 18),
  (19, 'Latur 2', 'Latur', 'active', 19),
  (20, 'Latur 3', 'Latur', 'active', 20),
  (21, 'Udgir 1', 'Udgir', 'active', 21),
  (22, 'Udgir 2', 'Udgir', 'active', 22),
  (23, 'Baramati 1', 'Baramati', 'active', 23),
  (24, 'Baramati 2', 'Baramati', 'active', 24),
  (25, 'Baramati 3', 'Baramati', 'active', 25),
  (26, 'Talegaon Dabhade 1', 'Talegaon Dabhade', 'active', 26),
  (27, 'Talegaon Dabhade 2', 'Talegaon Dabhade', 'active', 27),
  (28, 'Chakan 1', 'Chakan', 'active', 28),
  (29, 'Chakan 2', 'Chakan', 'active', 29),
  (30, 'Chakan 3', 'Chakan', 'active', 30),
  (31, 'Akluj 1', 'Akluj', 'active', 31),
  (32, 'Akluj 2', 'Akluj', 'active', 32),
  (33, 'Akluj 3', 'Akluj', 'active', 33),
  (34, 'Kalamb', 'Kalamb', 'active', 34),
  (35, 'Bhoom', 'Bhoom', 'active', 35),
  (36, 'Washi', 'Washi', 'active', 36),
  (37, 'Karamala', 'Karamala', 'active', 37),
  (38, 'Paranda', 'Paranda', 'active', 38),
  (39, 'Lohara', 'Lohara', 'active', 39),
  (40, 'Vadala', 'Vadala', 'active', 40),
  (41, 'Vairag', 'Vairag', 'active', 41),
  (42, 'Musum', 'Musum', 'active', 42),
  (43, 'Omerga', 'Omerga', 'active', 43),
  (44, 'Tuljapur', 'Tuljapur', 'active', 44),
  (45, 'Mohol', 'Mohol', 'active', 45),
  (46, 'Karkamb', 'Karkamb', 'active', 46),
  (47, 'Modnimb', 'Modnimb', 'active', 47),
  (48, 'Tembhurni', 'Tembhurni', 'active', 48),
  (49, 'Kurduwadi', 'Kurduwadi', 'active', 49),
  (50, 'Madha', 'Madha', 'active', 50),
  (51, 'Velapur', 'Velapur', 'active', 51),
  (52, 'Kadegaon', 'Kadegaon', 'active', 52),
  (53, 'Umbraj', 'Umbraj', 'active', 53),
  (54, 'Dahiwadi', 'Dahiwadi', 'active', 54),
  (55, 'Pusegaon', 'Pusegaon', 'active', 55),
  (56, 'Pusesavali', 'Pusesavali', 'active', 56),
  (57, 'Vaduj', 'Vaduj', 'active', 57),
  (58, 'Nagthane', 'Nagthane', 'active', 58),
  (59, 'Bhor', 'Bhor', 'active', 59),
  (60, 'Khed Shivapur', 'Khed Shivapur', 'active', 60),
  (61, 'Mahabaleshwar', 'Mahabaleshwar', 'active', 61),
  (62, 'Koregaon', 'Koregaon', 'active', 62),
  (63, 'Rahimatpur', 'Rahimatpur', 'active', 63),
  (64, 'Shirwal 1', 'Shirwal', 'active', 64),
  (65, 'Wai', 'Wai', 'active', 65),
  (66, 'Pachwad', 'Pachwad', 'active', 66),
  (67, 'Shirwal 2', 'Shirwal', 'active', 67),
  (68, 'Khanapur', 'Khanapur', 'active', 68),
  (69, 'Vita', 'Vita', 'active', 69),
  (70, 'Patan', 'Patan', 'active', 70),
  (71, 'Sangameshwar', 'Sangameshwar', 'active', 71),
  (72, 'Sawarde', 'Sawarde', 'active', 72),
  (73, 'Shringartali', 'Shringartali', 'active', 73),
  (74, 'Dapoli', 'Dapoli', 'active', 74),
  (75, 'Khed', 'Khed', 'active', 75),
  (76, 'Mandangad', 'Mandangad', 'active', 76),
  (77, 'Mangaon', 'Mangaon', 'active', 77),
  (78, 'Shrivardhan', 'Shrivardhan', 'active', 78),
  (79, 'Mahad', 'Mahad', 'active', 79),
  (80, 'Devgad', 'Devgad', 'active', 80),
  (81, 'Malvan', 'Malvan', 'active', 81),
  (82, 'Rajapur', 'Rajapur', 'active', 82),
  (83, 'Kudal', 'Kudal', 'active', 83),
  (84, 'Kankavli', 'Kankavli', 'active', 84),
  (85, 'Lanja', 'Lanja', 'active', 85),
  (86, 'Sawantwadi', 'Sawantwadi', 'active', 86),
  (87, 'Wachananagar', 'Wachananagar', 'active', 87),
  (88, 'Jath', 'Jath', 'active', 88),
  (89, 'Salgare', 'Salgare', 'active', 89),
  (90, 'Tasgaon', 'Tasgaon', 'active', 90),
  (91, 'Ashta', 'Ashta', 'active', 91),
  (92, 'Palus', 'Palus', 'active', 92),
  (93, 'Bambavade', 'Bambavade', 'active', 93),
  (94, 'Deorukh', 'Deorukh', 'active', 94),
  (95, 'Malkapur', 'Malkapur', 'active', 95),
  (96, 'Junoni', 'Junoni', 'active', 96),
  (97, 'Kavathe Mahakal', 'Kavathe Mahakal', 'active', 97),
  (98, 'Shirola', 'Shirola', 'active', 98),
  (99, 'Sangola', 'Sangola', 'active', 99),
  (100, 'Dighanchi', 'Dighanchi', 'active', 100),
  (101, 'Mahud', 'Mahud', 'active', 101),
  (102, 'Chadchan', 'Chadchan', 'active', 102),
  (103, 'Mangalwedha', 'Mangalwedha', 'active', 103),
  (104, 'Ambajogai', 'Ambajogai', 'active', 104),
  (105, 'Ausa', 'Ausa', 'active', 105),
  (106, 'Killari', 'Killari', 'active', 106),
  (107, 'Nilanga', 'Nilanga', 'active', 107),
  (108, 'Chakur', 'Chakur', 'active', 108),
  (109, 'Renapur', 'Renapur', 'active', 109),
  (110, 'Parli Vaijanath', 'Parli Vaijanath', 'active', 110),
  (111, 'Murud', 'Murud', 'active', 111),
  (112, 'Ahmedpur', 'Ahmedpur', 'active', 112),
  (113, 'Kingaon', 'Kingaon', 'active', 113),
  (114, 'Dharmabad', 'Dharmabad', 'active', 114),
  (115, 'Jalkot', 'Jalkot', 'active', 115),
  (116, 'Mukhed', 'Mukhed', 'active', 116),
  (117, 'Shirur Anantpal', 'Shirur Anantpal', 'active', 117),
  (118, 'Walandi', 'Walandi', 'active', 118),
  (119, 'Jejuri', 'Jejuri', 'active', 119),
  (120, 'Saswad', 'Saswad', 'active', 120),
  (121, 'Bhigwan', 'Bhigwan', 'active', 121),
  (122, 'Indapur', 'Indapur', 'active', 122),
  (123, 'Morgaon', 'Morgaon', 'active', 123),
  (124, 'Kedgaon', 'Kedgaon', 'active', 124),
  (125, 'Urulikanchan', 'Urulikanchan', 'active', 125),
  (126, 'Ghodegaon', 'Ghodegaon', 'active', 126),
  (127, 'Manchar', 'Manchar', 'active', 127),
  (128, 'Narayangaon', 'Narayangaon', 'active', 128),
  (129, 'Pargaon Shingave', 'Pargaon Shingave', 'active', 129),
  (130, 'Rajgurunagar', 'Rajgurunagar', 'active', 130),
  (131, 'Kamshet', 'Kamshet', 'active', 131),
  (132, 'Khopoli', 'Khopoli', 'active', 132),
  (133, 'Karjat', 'Karjat', 'active', 133),
  (134, 'Lonavala', 'Lonavala', 'active', 134)
ON DUPLICATE KEY UPDATE
  `location_name` = VALUES(`location_name`),
  `base_name` = VALUES(`base_name`),
  `status` = VALUES(`status`),
  `display_order` = VALUES(`display_order`);

-- 3. Create bsm_locations many-to-many junction table
CREATE TABLE IF NOT EXISTS `bsm_locations` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `bsm_id` INT NOT NULL,
  `location_id` INT NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_bsm_location` (`bsm_id`, `location_id`),
  KEY `idx_bsm_locations_bsm` (`bsm_id`),
  KEY `idx_bsm_locations_location` (`location_id`),
  CONSTRAINT `fk_bsm_locations_bsm` FOREIGN KEY (`bsm_id`) REFERENCES `hierarchy_users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_bsm_locations_loc` FOREIGN KEY (`location_id`) REFERENCES `locations` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 4. Add nullable location_id to retailers (Safe additive evolution)
SET @exist_ret_loc := (
  SELECT COUNT(*) FROM information_schema.COLUMNS 
  WHERE TABLE_SCHEMA = DATABASE() 
    AND TABLE_NAME = 'retailers' 
    AND COLUMN_NAME = 'location_id'
);
SET @sql_ret_loc := IF(@exist_ret_loc = 0, 
  'ALTER TABLE `retailers` ADD COLUMN `location_id` INT DEFAULT NULL, ADD CONSTRAINT `fk_retailers_location` FOREIGN KEY (`location_id`) REFERENCES `locations` (`id`) ON DELETE SET NULL, ADD KEY `idx_retailers_location` (`location_id`);', 
  'SELECT "Column location_id already exists on retailers";'
);
PREPARE stmt_ret FROM @sql_ret_loc;
EXECUTE stmt_ret;
DEALLOCATE PREPARE stmt_ret;

-- 5. Add nullable location_id to coupons (Safe additive evolution)
SET @exist_cpn_loc := (
  SELECT COUNT(*) FROM information_schema.COLUMNS 
  WHERE TABLE_SCHEMA = DATABASE() 
    AND TABLE_NAME = 'coupons' 
    AND COLUMN_NAME = 'location_id'
);
SET @sql_cpn_loc := IF(@exist_cpn_loc = 0, 
  'ALTER TABLE `coupons` ADD COLUMN `location_id` INT DEFAULT NULL, ADD CONSTRAINT `fk_coupons_location` FOREIGN KEY (`location_id`) REFERENCES `locations` (`id`) ON DELETE SET NULL, ADD KEY `idx_coupons_location` (`location_id`);', 
  'SELECT "Column location_id already exists on coupons";'
);
PREPARE stmt_cpn FROM @sql_cpn_loc;
EXECUTE stmt_cpn;
DEALLOCATE PREPARE stmt_cpn;
