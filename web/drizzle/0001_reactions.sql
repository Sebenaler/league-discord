CREATE TABLE "reactions" (
	"match_id" text NOT NULL,
	"member_id" text NOT NULL,
	"emoji" text NOT NULL,
	CONSTRAINT "reactions_match_id_member_id_emoji_pk" PRIMARY KEY("match_id","member_id","emoji")
);
--> statement-breakpoint
ALTER TABLE "reactions" ADD CONSTRAINT "reactions_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "reactions_by_member" ON "reactions" USING btree ("member_id");