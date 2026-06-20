-- CreateTable
CREATE TABLE "AdverseParty" (
    "id" SERIAL NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'PJ',
    "name" TEXT NOT NULL,
    "document" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "address" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdverseParty_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_ProcessAdverseParties" (
    "A" INTEGER NOT NULL,
    "B" INTEGER NOT NULL,

    CONSTRAINT "_ProcessAdverseParties_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE INDEX "AdverseParty_name_idx" ON "AdverseParty"("name");

-- CreateIndex
CREATE INDEX "AdverseParty_document_idx" ON "AdverseParty"("document");

-- CreateIndex
CREATE INDEX "_ProcessAdverseParties_B_index" ON "_ProcessAdverseParties"("B");

-- AddForeignKey
ALTER TABLE "_ProcessAdverseParties" ADD CONSTRAINT "_ProcessAdverseParties_A_fkey" FOREIGN KEY ("A") REFERENCES "AdverseParty"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ProcessAdverseParties" ADD CONSTRAINT "_ProcessAdverseParties_B_fkey" FOREIGN KEY ("B") REFERENCES "Process"("id") ON DELETE CASCADE ON UPDATE CASCADE;

