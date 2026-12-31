CREATE TABLE `track_words` (
	`track_id` int PRIMARY KEY,
	`model` varchar(100) NOT NULL,
	`words` mediumtext NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now())
);
--> statement-breakpoint
ALTER TABLE `track_words` ADD CONSTRAINT `track_words_track_id_tracks_id_fkey` FOREIGN KEY (`track_id`) REFERENCES `tracks`(`id`) ON DELETE CASCADE;