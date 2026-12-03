-- Audiência confirmada a partir de uma comunicação do monitoramento: guarda a
-- comunicação de origem. Só uma coluna nova e nula, com índice único e chave
-- estrangeira (SET NULL): nenhum dado existente muda e a imagem anterior
-- continua funcionando. Nada é preenchido sozinho; a coluna só recebe valor
-- quando a pessoa confere a sugestão e salva a audiência.

-- AlterTable
ALTER TABLE "Hearing" ADD COLUMN     "sourcePublicationId" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "Hearing_sourcePublicationId_key" ON "Hearing"("sourcePublicationId");

-- AddForeignKey
ALTER TABLE "Hearing" ADD CONSTRAINT "Hearing_sourcePublicationId_fkey" FOREIGN KEY ("sourcePublicationId") REFERENCES "CourtPublication"("id") ON DELETE SET NULL ON UPDATE CASCADE;
