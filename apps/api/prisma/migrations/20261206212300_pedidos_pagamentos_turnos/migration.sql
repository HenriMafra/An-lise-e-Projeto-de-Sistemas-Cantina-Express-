-- CreateEnum
CREATE TYPE "StatusPedido" AS ENUM ('AGUARDANDO_PAGAMENTO', 'PAGO', 'EM_PREPARO', 'PRONTO', 'RETIRADO', 'CANCELADO', 'NAO_RETIRADO');

-- CreateEnum
CREATE TYPE "MetodoPagamento" AS ENUM ('PIX', 'CARTAO');

-- CreateEnum
CREATE TYPE "StatusPagamento" AS ENUM ('PENDENTE', 'CONFIRMADO', 'RECUSADO', 'CANCELADO', 'ESTORNADO');

-- CreateTable
CREATE TABLE "turno" (
    "id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "inicio" TEXT NOT NULL,
    "fim" TEXT NOT NULL,
    "capacidade_por_janela" INTEGER NOT NULL DEFAULT 20,
    "dias_semana" INTEGER[] DEFAULT ARRAY[1, 2, 3, 4, 5, 6]::INTEGER[],
    "ativo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "turno_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pedido" (
    "id" TEXT NOT NULL,
    "numero" SERIAL NOT NULL,
    "usuario_id" TEXT NOT NULL,
    "turno_id" TEXT NOT NULL,
    "retirada_em" TIMESTAMP(3) NOT NULL,
    "status" "StatusPedido" NOT NULL DEFAULT 'AGUARDANDO_PAGAMENTO',
    "total_centavos" INTEGER NOT NULL,
    "codigo_retirada" TEXT NOT NULL,
    "motivo_cancelamento" TEXT,
    "expira_em" TIMESTAMP(3) NOT NULL,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMP(3) NOT NULL,
    "pago_em" TIMESTAMP(3),
    "pronto_em" TIMESTAMP(3),
    "finalizado_em" TIMESTAMP(3),

    CONSTRAINT "pedido_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "item_pedido" (
    "id" TEXT NOT NULL,
    "pedido_id" TEXT NOT NULL,
    "produto_id" TEXT NOT NULL,
    "nome_produto" TEXT NOT NULL,
    "quantidade" INTEGER NOT NULL,
    "preco_unitario_centavos" INTEGER NOT NULL,

    CONSTRAINT "item_pedido_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "item_adicional" (
    "id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "adicional_id" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "preco_centavos" INTEGER NOT NULL,

    CONSTRAINT "item_adicional_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pagamento" (
    "id" TEXT NOT NULL,
    "pedido_id" TEXT NOT NULL,
    "metodo" "MetodoPagamento" NOT NULL,
    "status" "StatusPagamento" NOT NULL DEFAULT 'PENDENTE',
    "valor_centavos" INTEGER NOT NULL,
    "referencia_gateway" TEXT NOT NULL,
    "pix_copia_e_cola" TEXT,
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmado_em" TIMESTAMP(3),
    "estornado_em" TIMESTAMP(3),

    CONSTRAINT "pagamento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "pedido_numero_key" ON "pedido"("numero");

-- CreateIndex
CREATE INDEX "pedido_turno_id_retirada_em_idx" ON "pedido"("turno_id", "retirada_em");

-- CreateIndex
CREATE INDEX "pedido_status_retirada_em_idx" ON "pedido"("status", "retirada_em");

-- CreateIndex
CREATE INDEX "pedido_usuario_id_criado_em_idx" ON "pedido"("usuario_id", "criado_em");

-- CreateIndex
CREATE UNIQUE INDEX "pagamento_referencia_gateway_key" ON "pagamento"("referencia_gateway");

-- CreateIndex
CREATE INDEX "pagamento_pedido_id_idx" ON "pagamento"("pedido_id");

-- CreateIndex
CREATE INDEX "pagamento_status_confirmado_em_idx" ON "pagamento"("status", "confirmado_em");

-- AddForeignKey
ALTER TABLE "pedido" ADD CONSTRAINT "pedido_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pedido" ADD CONSTRAINT "pedido_turno_id_fkey" FOREIGN KEY ("turno_id") REFERENCES "turno"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_pedido" ADD CONSTRAINT "item_pedido_pedido_id_fkey" FOREIGN KEY ("pedido_id") REFERENCES "pedido"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_pedido" ADD CONSTRAINT "item_pedido_produto_id_fkey" FOREIGN KEY ("produto_id") REFERENCES "produto"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_adicional" ADD CONSTRAINT "item_adicional_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "item_pedido"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pagamento" ADD CONSTRAINT "pagamento_pedido_id_fkey" FOREIGN KEY ("pedido_id") REFERENCES "pedido"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- RF10: não pode haver dois pedidos EM ABERTO com o mesmo código de retirada.
-- Índice único PARCIAL (só vale para os status abertos): códigos de pedidos finalizados podem se repetir.
CREATE UNIQUE INDEX "pedido_codigo_retirada_aberto_key" ON "pedido" ("codigo_retirada")
  WHERE "status" IN ('AGUARDANDO_PAGAMENTO', 'PAGO', 'EM_PREPARO', 'PRONTO');
