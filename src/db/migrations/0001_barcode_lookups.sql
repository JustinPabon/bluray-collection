CREATE TABLE `barcode_lookups` (
	`upc` text PRIMARY KEY NOT NULL,
	`source` text NOT NULL,
	`found` integer NOT NULL,
	`title` text,
	`brand` text,
	`fetched_at` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL
);
