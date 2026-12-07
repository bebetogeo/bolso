# Decisões do Bolso

Escolhas feitas de propósito, com o motivo. Antes de "simplificar" algo que parece estranho no código, veja se está aqui.
Uma decisão nova, ou a mudança de uma antiga, entra neste arquivo no mesmo commit.

Formato: **decisão** — por quê — onde está / como é garantido.

## Privacidade

1. **Nenhum dado sai do aparelho.** Sem servidor, sem conta, sem telemetria, sem biblioteca carregada de fora.
   — O app guarda extratos de pessoas reais.
   — `index.html`: `Content-Security-Policy` com `connect-src 'self'` e `script-src 'self'`; o navegador bloqueia qualquer envio para outro endereço. Bibliotecas ficam em `vendor/`.
2. **Nada de script dentro do HTML.** O ajuste de tema roda em `tema.js`.
   — A trava acima proíbe scripts embutidos; é ela que impede código injetado de rodar.
3. **Nomes de lojas e pessoas da usuária nunca vão para o vocabulário público** (`REGRAS_POR_CAT` em `dados-padrao.js`, `classificador.js`).
   — O repositório é público. O que é dela fica nas regras salvas no aparelho.
4. **Testes usam dados inventados.** Os arquivos de `testes/` não têm lançamentos reais.

## Totais

5. **O que conta como gasto ou entrada é decidido num lugar só:** `ehGasto(tx)`, `ehEntrada(tx)` e `valorNoTotal(tx)` em `app.js`.
   — Antes, o teste "é movimentação, não conta" estava espalhado em dezenas de pontos e as telas podiam discordar.
   — `testes/rodar.html` confere os casos.
6. **Transferência, fatura, aplicação e resgate não contam** (categoria do tipo `mov`). **Estorno abate o gasto de origem**, sem virar entrada.
7. **Vaquinha e devolução abatem o gasto no mês do gasto**; o lançamento do banco não é alterado, só ganha o vínculo (`vaquinhaDe`, `vaqValor`).

## Classificação

8. **Regra do usuário exige o mesmo tipo** (`tipoCombina`): uma regra criada num gasto não pega uma entrada.
   — Um Pix recebido de alguém não pode virar "presente" só porque um Pix enviado à mesma pessoa foi.
9. **Regras casam pelo começo das palavras; uma palavra única de até 4 letras precisa casar inteira.**
   — "PAO" pegava "PAOLO". Com 5+ letras o prefixo continua valendo (nomes cortados pelo banco, "CARLOS EDU").
10. **Letra solta se junta à palavra seguinte no texto da regra** (`textoRegra`).
11. **O que a pessoa escolheu nunca é refeito pelo automático** (`catOrigem === 'usuario'`), inclusive "Sem categoria".
12. **Transferência para a própria titular vira "não conta"**, aprendendo o nome da titular (`aprenderTitular`); só quando o nome aparece dos dois lados e não é estorno.
    — A primeira versão aprendeu "Pix Nao Efetuado" como titular.
29. **Classificar sozinho só o que se repete** (`porRepeticao` em `classificador.js`, ligado por padrão em Ajustes › Regras): na importação, sem regra dela, uma loja ou pessoa que já apareceu 3 vezes ou mais no mesmo sentido, **sempre** na mesma categoria, entra classificada (`catOrigem: 'repeticao'`, marca ↻). Pix ainda precisa de valor entre 80% do menor e 125% do maior dos anteriores.
    — Medido com um ano de lançamentos reais, refeito em ordem de data: 539 de 540 certos. Das 195 classificações feitas à mão, pegaria 14 (13 certas): as regras já cobrem quase toda repetição; o ganho é em Pix para pessoas, que não viram regra.
    — O que a repetição classificou não ensina nada (nem o aprendizado, nem a própria repetição), para um erro não se espalhar sozinho.
    — Medido e não adotado: pedaços de palavra no aprendizado (sugere em mais lançamentos, mas erra mais: 71% contra 78% de acerto) e tirar a pista dobrada (mesmo resultado). A confiança do Naive Bayes não separa acerto de erro (79% contra 78% com corte em 0,8), então não serve de filtro.
30. **A medida é toques por mês, não % de acerto** (`testes/medir-esforco.html`: refaz uma cópia de segurança mês a mês, como se ela começasse do zero, e conta 1 toque quando a categoria certa está nos botões, 3 quando precisa de "Outra…" e 3 por conserto). Com um ano de dados reais, de 53 para 41 toques por mês:
    - **A regra genérica "Pix enviado → Pix e transferências" não classifica sozinha** (`classificarPorRegra` só usa as genéricas com `comGenericas`, que só a sugestão ✦ passa). Errava 99 vezes e acertava 29; consertos foram de 7,7 para 1,1 por mês.
    - **Os botões rápidos trazem a subcategoria** (os 3 mais usados por subcategoria no mesmo tipo e faixa de valor). 78 de 143 perguntas caras tinham a categoria certa no botão, mas não a subcategoria.
    - **Classificar um Pix para pessoa leva junto os outros Pix sem categoria para ela com valor parecido** (80% a 125%, `mesmoGrupo`, `grupoPix`), com Desfazer. Valor bem diferente fica de fora (o mesmo Pix pode ser aluguel ou outra coisa).
31. **Medido e não adotado (dezembro de 2026):** classificar sozinho pela confiança do aprendizado. "Pureza" (a palavra decisiva sempre levou àquela categoria) com "apoio" de 3+ exemplos acerta 99%, mas esses casos já são pegos por regra e repetição: ganho de 0,4 toque por mês. Esconder a ✦ quando a pureza é baixa piora (a ✦ fraca ainda acerta metade). Agrupar todo lançamento de mesmo nome (não só Pix) quase não muda: as regras já levam os parecidos.

## Vaquinha e devolução

13. **Vaquinha:** 3 ou mais pessoas, cada uma até 40% do gasto, soma entre 30% e 120%, de 3 dias antes a 7 dias depois. Quem manda dinheiro todo mês fica de fora, e **salário e pensão nunca entram**.
    — Pagamentos de pacientes perto do pagamento da contadora viraram uma falsa vaquinha.
    — Os números ficam em `POLITICA`, em `dados-padrao.js`.
14. **Devolução:** mesmo nome e mesmo valor em até 10 dias, ou reembolso exato com centavos por uma pessoa em até 4 Pix.
15. **Sempre como sugestão, nunca automático.** A usuária confirma; tudo tem "desfazer". Única exceção: a repetição (item 29).

## Dados

16. **O backup leva tudo** (lançamentos, categorias criadas, regras, pessoas, ajustes) e mostra data e conteúdo antes de restaurar.
    — Categorias criadas no computador não chegaram ao celular numa versão antiga.
17. **Categorias padrão movidas ou apagadas são remapeadas** (`resolverCat`), em vez de recriadas.
18. **"Limpar dados" pede para salvar uma cópia antes.**
19. **Desfazer em vez de confirmar:** ações em massa mostram um aviso com "Desfazer" por 8 segundos.
22. **Dinheiro em centavos:** cada valor fica guardado em reais com 2 casas exatas (`round2` ao importar e ao salvar) e toda soma é feita em centavos inteiros (`cent`, `somaR` em `util.js`).
    — Somar números quebrados direto dá 0,30000000000000004; somando em centavos, o total bate com o extrato.
    — Guardar em reais (e não em centavos) mantém as cópias antigas e o formato que o celular da usuária já tem.
23. **Migrações numeradas:** cada mudança no formato dos dados é um passo com número em `MIGRACOES` (`app.js`), que roda uma vez, em ordem. O número feito fica em kv `migracao` e vai na cópia de segurança.
    — Antes eram marcas soltas (`cat-pensao`, `cat-seguros`) que ficavam no aparelho: uma cópia antiga restaurada não passava pelos passos que faltavam.
    — Cópia sem número (antes da 2.11) tem o número deduzido da versão (`migracaoDaCopia`). Cópia de versão mais nova que o app é recusada.
    — Passo novo vai no fim da lista; nunca renumere um que já existe.
28. **Restaurar a cópia é tudo ou nada:** a cópia é conferida (`validarBackup`), migrada só na memória e gravada numa transação só (`gravarTudo`), junto com vaquinhas recusadas e histórico de importações. Se algo falhar, o aparelho fica como estava; logo depois, "Desfazer" volta ao que havia antes.

## Arquivos

24. **Separados por assunto, sem ferramenta de build** (o app roda direto do GitHub Pages e offline):
    `dados-padrao.js` (limites, regras embutidas, categorias iniciais) → `nucleo.js` (números, centavos, texto, OFX, CSV, conferência da cópia) → `util.js` (formatação, datas de hoje) → `classificador.js` → `sugestoes.js` (vaquinha e devolução) → `extrato-pdf.js` → `app.js` (banco, telas).
    Cada um expõe um objeto (`BolsoPadrao`, `BolsoNucleo`, `BolsoUtil`) e o `app.js` pega o que usa no topo. `nucleo.js` não usa nada do navegador além de `TextDecoder`: roda também no Node (`npm test`); função pura nova vai nele, com teste em `testes/nucleo.test.js`. `sugestoes.js` precisa do estado do app: é uma função (`BolsoSugestoes({ state, ... })`) que o `app.js` chama passando o que ela usa.
    Arquivo novo entra no `index.html`, no `ATIVOS` do `sw.js` e em `testes/rodar.html`.

## Regras, meses e reembolsos

25. **Regra pode ter faixa de valor e nome** (`min`, `max`, `nome`). As com faixa são testadas antes das sem faixa, porque são mais específicas: o mesmo Pix para a mesma pessoa pode ser aluguel (R$ 1.000 a R$ 2.000) ou outra coisa. Mesmo texto com faixas diferentes são regras diferentes (`chaveRegra`). O nome só muda o que aparece na lista (`nomeExibido`); a descrição do banco continua guardada e na busca.
26. **Mês de competência** (`tx.competencia`, opcional): a conta de novembro paga em dezembro pode contar em novembro. Vale para categorias, orçamento, maiores gastos, pessoas, ritmo e ano (`mesDe`). Entrou, Saiu e saldo continuam na data do extrato, para bater com o banco.
27. **Reembolso maior que o gasto:** a parte que abateu o gasto não conta; a sobra conta como entrada. O Pix só vira "não conta" se foi usado inteiro. Em Entrou, uma entrada que abateu gasto (rateio ou vaquinha) conta só pelo que sobrou dela (`valorLiquidoEntrada`).
    — Antes a sobra sumia: o Pix inteiro virava "não conta".

## Publicação

20. **Cada versão muda, juntos, `VERSAO` em `app.js`, `V` em `sw.js` e todos os `?v=` do `index.html`** (os testes conferem). O service worker novo recarrega o app.
21. **Publicar (push) só quando o dono pedir.** Antes disso: testar no navegador e fazer o commit.
32. **Nunca misturar arquivos de versões diferentes.** O GitHub Pages guarda cada arquivo por até 10 minutos, separado; logo depois de publicar, o celular podia abrir o `app.js` novo com o `util.js` antigo. Por isso:
    - cada arquivo do app vai com a versão no endereço (`app.js?v=2.16.0`), e o service worker guarda exatamente esses endereços;
    - sem internet, um arquivo com `?v=` só sai do cache na versão pedida, nunca outra;
    - se um arquivo não carregar, o `tema.js` recarrega a página uma vez (ela volta inteira a uma versão só); se falhar de novo, avisa em vez de ficar em branco. O `init` do `app.js` libera a próxima recarga.
