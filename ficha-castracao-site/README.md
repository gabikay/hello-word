# Ficha de Controle – Castração

Site de cadastro de animais organizado por **senha, nome do responsável, nome do animal e microchip**.
Funciona sem internet e sem instalar nada: é só abrir o `index.html` no Chrome ou no Edge.

## Como usar

1. Dê dois cliques em `index.html`.
2. **Importar planilha**: escolha a ficha (.xlsx, .xls ou .csv). O sistema acha sozinho a linha do cabeçalho e as colunas
   (aceita nomes como "Nº", "Senha", "Tutor", "Responsável", "Proprietário", "Nome do animal", "Microchip"…).
   Confira a correspondência e clique em **Importar para o banco**. Com a opção marcada, ele já baixa a planilha organizada.
3. **Novo cadastro**: formulário para cadastrar à mão. A senha seguinte já vem preenchida.
   Cidade e data da castração já vêm preenchidas com as do último cadastro (num mutirão elas se repetem).
4. **Cadastros**: busca, filtros por cidade e por data da castração, ordenação por coluna, editar e excluir.
   Para corrigir um dado, **clique nele na tabela**, digite o certo e aperte Enter (Esc cancela).
   Aparece um aviso com **Desfazer** por alguns segundos. Corrigir um campo amarelo tira o amarelo.
   O botão **Preencher cidade e data** coloca a cidade e/ou a data em todos os cadastros que estão na tela
   (use a busca e os filtros para escolher quais; por padrão só preenche onde estiver vazio).
5. **Exportar / Backup**: Excel ou CSV com tudo, e backup/restauração do banco.

## Regras

- Reimportar a mesma planilha **não duplica**: o animal é reconhecido pelo microchip ou, se não tiver, pela senha + nome do animal.
- A planilha exportada traz uma aba **Pendências** com cadastros sem microchip, microchip fora do padrão de 15 dígitos,
  microchip repetido ou faltando senha/responsável/animal.
- Ao salvar pelo formulário, o sistema avisa se a senha ou o microchip já existem.
- **Amarelo = dúvida de leitura.** Se a planilha tiver a coluna "Conferir (dúvida)" com os nomes dos campos
  (ex.: `CPF, Nome do animal`), esses campos aparecem em amarelo na lista e no formulário. Passe o mouse para ver o motivo,
  use "Só com dúvida" para filtrar e, depois de conferir, marque "Já conferi na ficha original" ao editar para tirar o amarelo.

## Onde ficam os dados

No banco local do navegador (IndexedDB), neste computador e neste navegador.
Se abrir em outro navegador ou outro computador, os dados não aparecem lá. Use **Baixar backup** com frequência —
limpar os dados de navegação apaga o banco.

`exemplo-ficha.xlsx` é uma planilha de teste.
