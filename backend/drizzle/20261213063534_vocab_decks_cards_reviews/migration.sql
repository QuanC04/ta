CREATE TABLE `cards` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`deck_id` int NOT NULL,
	`word` varchar(200) NOT NULL,
	`phonetic` varchar(200) NOT NULL DEFAULT '',
	`meaning` varchar(1000) NOT NULL DEFAULT '',
	`example` varchar(2000) NOT NULL DEFAULT '',
	`note` varchar(2000) NOT NULL DEFAULT '',
	`track_id` int,
	`clip_start_sec` double,
	`clip_end_sec` double,
	`ease` double NOT NULL DEFAULT 2.5,
	`interval_days` int NOT NULL DEFAULT 0,
	`repetitions` int NOT NULL DEFAULT 0,
	`lapses` int NOT NULL DEFAULT 0,
	`due_day` date,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `cards_deck_word_idx` UNIQUE INDEX(`deck_id`,`word`)
);
--> statement-breakpoint
CREATE TABLE `decks` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`name` varchar(100) NOT NULL,
	`track_id` int,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `name_unique` UNIQUE INDEX(`name`)
);
--> statement-breakpoint
CREATE TABLE `reviews` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`card_id` int NOT NULL,
	`day` date NOT NULL,
	`rating` smallint NOT NULL,
	`interval_days` int NOT NULL,
	`ease` double NOT NULL,
	`reviewed_at` timestamp NOT NULL DEFAULT (now())
);
--> statement-breakpoint
CREATE INDEX `cards_due_day_idx` ON `cards` (`due_day`);--> statement-breakpoint
CREATE INDEX `cards_track_id_idx` ON `cards` (`track_id`);--> statement-breakpoint
CREATE INDEX `decks_track_id_idx` ON `decks` (`track_id`);--> statement-breakpoint
CREATE INDEX `reviews_card_id_idx` ON `reviews` (`card_id`);--> statement-breakpoint
CREATE INDEX `reviews_day_idx` ON `reviews` (`day`);--> statement-breakpoint
ALTER TABLE `cards` ADD CONSTRAINT `cards_deck_id_decks_id_fkey` FOREIGN KEY (`deck_id`) REFERENCES `decks`(`id`) ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE `cards` ADD CONSTRAINT `cards_track_id_tracks_id_fkey` FOREIGN KEY (`track_id`) REFERENCES `tracks`(`id`) ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE `decks` ADD CONSTRAINT `decks_track_id_tracks_id_fkey` FOREIGN KEY (`track_id`) REFERENCES `tracks`(`id`) ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE `reviews` ADD CONSTRAINT `reviews_card_id_cards_id_fkey` FOREIGN KEY (`card_id`) REFERENCES `cards`(`id`) ON DELETE CASCADE;