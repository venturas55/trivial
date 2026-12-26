-- AlterTable
ALTER TABLE `Game` ADD COLUMN `pausedAt` DATETIME(3) NULL,
    ADD COLUMN `winnerPlayerId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `GameTurn` ADD COLUMN `isCenter` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `isWedge` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `QuestionUsed` ADD COLUMN `correctOptionIndex` INTEGER NOT NULL DEFAULT 0;
