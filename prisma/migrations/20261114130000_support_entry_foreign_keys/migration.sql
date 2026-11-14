-- Feature-031.7: a trilha de entradas de suporte aponta para escritório e
-- usuário de verdade. Sem as chaves, a trilha podia referenciar escritório ou
-- usuário inexistente e excluir um escritório não era bloqueado (a trilha de
-- auditoria some junto ou fica órfã). RESTRICT: quem tem trilha não é excluído.

-- CreateIndex
CREATE INDEX "SupportEntry_userId_idx" ON "SupportEntry"("userId");

-- AddForeignKey
ALTER TABLE "SupportEntry" ADD CONSTRAINT "SupportEntry_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportEntry" ADD CONSTRAINT "SupportEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
