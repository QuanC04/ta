CREATE TABLE `tracks` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`title` varchar(255) NOT NULL,
	`original_name` varchar(255) NOT NULL,
	`file_name` varchar(64) NOT NULL,
	`size_bytes` int NOT NULL,
	`duration_sec` double,
	`position_sec` double NOT NULL DEFAULT 0,
	`playback_rate` double NOT NULL DEFAULT 1,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`last_played_at` timestamp,
	CONSTRAINT `file_name_unique` UNIQUE INDEX(`file_name`)
);
