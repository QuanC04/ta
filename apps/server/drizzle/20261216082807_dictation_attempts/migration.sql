CREATE TABLE `dictation_attempts` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`track_id` int NOT NULL,
	`position` int NOT NULL,
	`line_text` text NOT NULL,
	`score` smallint NOT NULL,
	`day` date NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now())
);
--> statement-breakpoint
CREATE INDEX `dictation_attempts_track_position_idx` ON `dictation_attempts` (`track_id`,`position`);--> statement-breakpoint
CREATE INDEX `dictation_attempts_day_idx` ON `dictation_attempts` (`day`);--> statement-breakpoint
ALTER TABLE `dictation_attempts` ADD CONSTRAINT `dictation_attempts_track_id_tracks_id_fkey` FOREIGN KEY (`track_id`) REFERENCES `tracks`(`id`) ON DELETE CASCADE;