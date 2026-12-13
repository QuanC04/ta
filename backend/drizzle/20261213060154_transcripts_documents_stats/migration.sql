CREATE TABLE `folder_documents` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`folder_id` int NOT NULL,
	`file_name` varchar(255) NOT NULL,
	`content` mediumtext NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now())
);
--> statement-breakpoint
CREATE TABLE `listening_days` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`day` date NOT NULL,
	`track_id` int,
	`seconds` int NOT NULL DEFAULT 0,
	CONSTRAINT `listening_days_day_track_idx` UNIQUE INDEX(`day`,`track_id`)
);
--> statement-breakpoint
CREATE TABLE `transcript_lines` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`track_id` int NOT NULL,
	`position` int NOT NULL,
	`speaker` varchar(50),
	`text` text NOT NULL,
	`start_sec` double,
	`end_sec` double,
	CONSTRAINT `transcript_lines_track_position_idx` UNIQUE INDEX(`track_id`,`position`)
);
--> statement-breakpoint
CREATE TABLE `transcripts` (
	`track_id` int PRIMARY KEY,
	`label` varchar(100),
	`updated_at` timestamp NOT NULL DEFAULT (now())
);
--> statement-breakpoint
CREATE INDEX `folder_documents_folder_id_idx` ON `folder_documents` (`folder_id`);--> statement-breakpoint
ALTER TABLE `folder_documents` ADD CONSTRAINT `folder_documents_folder_id_folders_id_fkey` FOREIGN KEY (`folder_id`) REFERENCES `folders`(`id`) ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE `listening_days` ADD CONSTRAINT `listening_days_track_id_tracks_id_fkey` FOREIGN KEY (`track_id`) REFERENCES `tracks`(`id`) ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE `transcript_lines` ADD CONSTRAINT `transcript_lines_track_id_transcripts_track_id_fkey` FOREIGN KEY (`track_id`) REFERENCES `transcripts`(`track_id`) ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE `transcripts` ADD CONSTRAINT `transcripts_track_id_tracks_id_fkey` FOREIGN KEY (`track_id`) REFERENCES `tracks`(`id`) ON DELETE CASCADE;