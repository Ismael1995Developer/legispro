-- Titular social entra pela ponte sem credencial local.
ALTER TABLE "User" ALTER COLUMN "passwordHash" DROP NOT NULL;
