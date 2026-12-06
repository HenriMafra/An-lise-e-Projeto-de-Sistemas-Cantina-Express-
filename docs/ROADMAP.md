# Cantina Express — Plano das 4 semanas

O professor definiu **4 semanas**, cada uma construindo uma parte do projeto de forma incremental. Cada semana é um
estado do repositório guardado em uma **branch** (`semana-1` … `semana-4`), então dá para mostrar exatamente o que
existia ao fim de cada uma:

```bash
git checkout semana-2   # volta o código para o fim da semana 2
git checkout main       # volta para a versão final
```

| Semana | Tema | O que fica pronto | Requisitos | Documento |
|---|---|---|---|---|
| **1** | Análise de requisitos | Problema, atores, escopo, requisitos funcionais e não funcionais, regras de negócio, critérios de aceite | Todos especificados | [semana-1.md](semanas/semana-1.md) |
| **2** | Arquitetura, ferramentas e fundação | Arquitetura cliente-servidor/MVC, diagramas UML, padrões de projeto, stack, ADRs, plano de tarefas. Base do código: monorepo, banco, API, login com e-mail institucional, perfis, cardápio com cache, adicionais (Decorator), carrinho, CRUD de produtos | RF01, RF02, RF03, RF11, RF12 (parcial), RNF01, RNF05, RNF06 | [semana-2.md](semanas/semana-2.md) |
| **3** | Fluxo principal: pedido, pagamento e cozinha | Turnos e horários, pedido com máquina de estados, Pix e cartão simulados (Adapter + Factory), webhook, cancelamento com estorno, fila da cozinha em tempo real, retirada por código | RF04–RF06, RF08–RF10, RF12, RF15, RF16, RN01–RN03, RN05–RN07, RNF08, RNF11 | [semana-3.md](semanas/semana-3.md) |
| **4** | Gestão, qualidade e entrega final | Notificações e-mail/push (Factory), funcionários, relatórios PDF/CSV, histórico e repetir, LGPD, auditoria, "Não retirado", testes de aceite, cobertura, teste de carga, Docker e CI | RF07, RF13, RF14, RF17, RN04, RNF02–RNF04, RNF07, RNF09, RNF12, RNF13 | [semana-4.md](semanas/semana-4.md) |

## Por que essa divisão

1. **Semana 1** responde *o quê* e *por quê*. No SDD a especificação vem antes do código.
2. **Semana 2** responde *como*: arquitetura e ferramentas. Para provar que a arquitetura funciona, a base do
   código já roda de ponta a ponta (login e cardápio), porque sem usuário e cardápio não existe pedido.
3. **Semana 3** entrega o fluxo principal do negócio (o caso de uso "fazer um pedido" inteiro).
4. **Semana 4** entrega o que transforma o protótipo em produto: gestão, relatórios, notificações, privacidade e
   as provas de qualidade (testes, carga, CI).

Cada semana a partir da 2 é **utilizável de ponta a ponta** (não é "só o back-end" ou "só as telas"). A ordem segue as
dependências da [divisão em tarefas](sdd/tasks.md): fases 0–2 do SDD → semana 2, fases 3–4 → semana 3, fases 5–6 →
semana 4. O front-end é feito junto com cada fase, e não no fim.
