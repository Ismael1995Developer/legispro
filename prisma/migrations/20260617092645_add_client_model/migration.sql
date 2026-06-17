-- CreateTable
CREATE TABLE "Client" (
    "id" SERIAL NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'PF',
    "name" TEXT NOT NULL,
    "cpf" TEXT,
    "cnpj" TEXT,
    "rg" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "cellphone" TEXT,
    "whatsapp" TEXT,
    "birthDate" TEXT,
    "gender" TEXT,
    "maritalStatus" TEXT,
    "profession" TEXT,
    "nationality" TEXT DEFAULT 'Brasileira',
    "company" TEXT,
    "companyCnpj" TEXT,
    "zipCode" TEXT,
    "address" TEXT,
    "number" TEXT,
    "complement" TEXT,
    "neighborhood" TEXT,
    "city" TEXT,
    "state" TEXT,
    "country" TEXT NOT NULL DEFAULT 'Brasil',
    "isUnderprivileged" BOOLEAN NOT NULL DEFAULT false,
    "monthlyIncome" DOUBLE PRECISION,
    "dependents" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "convertedFromBookingId" INTEGER,
    "convertedFromLeadId" INTEGER,
    "createdById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Client_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Client_convertedFromBookingId_key" ON "Client"("convertedFromBookingId");

-- CreateIndex
CREATE INDEX "Client_type_isActive_idx" ON "Client"("type", "isActive");

-- CreateIndex
CREATE INDEX "Client_name_idx" ON "Client"("name");

-- CreateIndex
CREATE INDEX "Client_cpf_idx" ON "Client"("cpf");

-- CreateIndex
CREATE INDEX "Client_cnpj_idx" ON "Client"("cnpj");

-- CreateIndex
CREATE INDEX "Client_email_idx" ON "Client"("email");

-- AddForeignKey
ALTER TABLE "Client" ADD CONSTRAINT "Client_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
