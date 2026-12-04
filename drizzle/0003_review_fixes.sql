DROP INDEX "notifications_response";--> statement-breakpoint
DELETE FROM "notifications" a USING "notifications" b WHERE a."feedback_response_id" = b."feedback_response_id" AND a."recipient" = b."recipient" AND a."created_at" > b."created_at";--> statement-breakpoint
DELETE FROM "notifications" a USING "notifications" b WHERE a."feedback_response_id" = b."feedback_response_id" AND a."recipient" = b."recipient" AND a."created_at" = b."created_at" AND a."id" > b."id";--> statement-breakpoint
CREATE UNIQUE INDEX "notifications_response_recipient" ON "notifications" USING btree ("feedback_response_id","recipient");--> statement-breakpoint
CREATE INDEX "qr_scans_business_time" ON "qr_scans" USING btree ("business_id","scanned_at");