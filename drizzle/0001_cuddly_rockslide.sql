PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_app_reg_overrides` (
	`app_object_id` text PRIMARY KEY NOT NULL,
	`app_id` text NOT NULL,
	`monitoring_enabled` integer DEFAULT true NOT NULL,
	`template_id` text,
	`channel_override_ids` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`template_id`) REFERENCES `threshold_templates`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
INSERT INTO `__new_app_reg_overrides`("app_object_id", "app_id", "monitoring_enabled", "template_id", "channel_override_ids", "created_at", "updated_at") SELECT "app_object_id", "app_id", "monitoring_enabled", "template_id", "channel_override_ids", "created_at", "updated_at" FROM `app_reg_overrides`;--> statement-breakpoint
DROP TABLE `app_reg_overrides`;--> statement-breakpoint
ALTER TABLE `__new_app_reg_overrides` RENAME TO `app_reg_overrides`;--> statement-breakpoint
PRAGMA foreign_keys=ON;