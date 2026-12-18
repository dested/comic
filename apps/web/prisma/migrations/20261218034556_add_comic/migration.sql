-- CreateTable
CREATE TABLE "comic" (
    "id" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "title" TEXT,
    "spec" JSONB,
    "warnings" JSONB,
    "error" TEXT,
    "rounds" INTEGER NOT NULL DEFAULT 0,
    "ms" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "comic_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "comic_created_at_idx" ON "comic"("created_at");
