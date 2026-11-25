-- Tentativas seguidas de senha errada. Em 3, o login exige o código do e-mail.
ALTER TABLE "User" ADD COLUMN "failedLoginCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD COLUMN "loginLockedAt" TIMESTAMP(3);
