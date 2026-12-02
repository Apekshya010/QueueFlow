-- AlterEnum
ALTER TYPE "JobStatus" ADD VALUE 'DELAYED';

-- AlterTable
ALTER TABLE "jobs" ADD COLUMN     "delay_ms" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "scheduled_for" TIMESTAMP(3);
