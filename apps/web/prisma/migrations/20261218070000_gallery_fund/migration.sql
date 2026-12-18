-- AlterTable
ALTER TABLE "comic" ADD COLUMN     "cost_usd" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "featured" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "hidden_reason" TEXT,
ADD COLUMN     "ip_hash" TEXT,
ADD COLUMN     "reports" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "source" TEXT NOT NULL DEFAULT 'user',
ADD COLUMN     "visible" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "votes" INTEGER NOT NULL DEFAULT 0,
ALTER COLUMN "status" SET DEFAULT 'checking';

-- CreateTable
CREATE TABLE "vote" (
    "comic_id" TEXT NOT NULL,
    "voter" TEXT NOT NULL,
    "ip_hash" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vote_pkey" PRIMARY KEY ("comic_id","voter")
);

-- CreateTable
CREATE TABLE "report" (
    "comic_id" TEXT NOT NULL,
    "reporter" TEXT NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "report_pkey" PRIMARY KEY ("comic_id","reporter")
);

-- CreateTable
CREATE TABLE "spend" (
    "id" SERIAL NOT NULL,
    "comic_id" TEXT,
    "step" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "input_tokens" INTEGER NOT NULL DEFAULT 0,
    "output_tokens" INTEGER NOT NULL DEFAULT 0,
    "cache_read" INTEGER NOT NULL DEFAULT 0,
    "cache_write" INTEGER NOT NULL DEFAULT 0,
    "usd" DOUBLE PRECISION NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "spend_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "setting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "setting_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "vote_comic_id_ip_hash_key" ON "vote"("comic_id", "ip_hash");

-- CreateIndex
CREATE INDEX "spend_created_at_idx" ON "spend"("created_at");

-- CreateIndex
CREATE INDEX "comic_visible_votes_idx" ON "comic"("visible", "votes");

-- CreateIndex
CREATE INDEX "comic_ip_hash_created_at_idx" ON "comic"("ip_hash", "created_at");

-- AddForeignKey
ALTER TABLE "vote" ADD CONSTRAINT "vote_comic_id_fkey" FOREIGN KEY ("comic_id") REFERENCES "comic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report" ADD CONSTRAINT "report_comic_id_fkey" FOREIGN KEY ("comic_id") REFERENCES "comic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "spend" ADD CONSTRAINT "spend_comic_id_fkey" FOREIGN KEY ("comic_id") REFERENCES "comic"("id") ON DELETE SET NULL ON UPDATE CASCADE;
