CREATE TABLE `bookmarks` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`track_id` int NOT NULL,
	`time_sec` double NOT NULL,
	`note` varchar(2000) NOT NULL DEFAULT '',
	`created_at` timestamp NOT NULL DEFAULT (now())
);
--> statement-breakpoint
CREATE TABLE `folders` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`name` varchar(100) NOT NULL,
	`level` varchar(20),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `name_unique` UNIQUE INDEX(`name`)
);
--> statement-breakpoint
CREATE TABLE `waveforms` (
	`track_id` int PRIMARY KEY,
	`points_per_sec` smallint NOT NULL,
	`peaks` mediumtext NOT NULL
);
--> statement-breakpoint
ALTER TABLE `tracks` ADD `folder_id` int;--> statement-breakpoint
CREATE INDEX `bookmarks_track_time_idx` ON `bookmarks` (`track_id`,`time_sec`);--> statement-breakpoint
CREATE INDEX `tracks_folder_id_idx` ON `tracks` (`folder_id`);--> statement-breakpoint
ALTER TABLE `bookmarks` ADD CONSTRAINT `bookmarks_track_id_tracks_id_fkey` FOREIGN KEY (`track_id`) REFERENCES `tracks`(`id`) ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE `tracks` ADD CONSTRAINT `tracks_folder_id_folders_id_fkey` FOREIGN KEY (`folder_id`) REFERENCES `folders`(`id`) ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE `waveforms` ADD CONSTRAINT `waveforms_track_id_tracks_id_fkey` FOREIGN KEY (`track_id`) REFERENCES `tracks`(`id`) ON DELETE CASCADE;