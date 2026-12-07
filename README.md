# DM Field — link compartilhado

1. No Firebase, Firestore > Regras, copie todo o conteúdo de firestore.rules e publique.
2. No GitHub carregue os arquivos do pacote, substituindo os de mesmo nome. Não publique firestore.rules nem este README se não desejar. Não apague banco, registros ou dados locais.
3. No computador já autorizado, abra DM Field, atualize com Ctrl+Shift+R, acesse Nuvem e backup e clique Gerar link compartilhado. Copie e compartilhe esse link somente com a equipe autorizada.
4. O link inclui um código de convite na parte #convite. O navegador cria a identificação anônima e a autorização automaticamente. Sem copiar UID, e-mail ou senha.
5. Teste em um navegador novo: confira clientes e visitas, registre uma visita real e confira no PC.

Os dispositivos previamente cadastrados com authorized=true e sem role continuam administradores. Para restringir um deles, remova sua autorização pelo console e abra o link de convite. Operadores podem consultar clientes e visitas e criar visitas; não podem alterar ou excluir registros existentes, nem ler a coleção de dados cadastrais privados (directory) ou Analytics manual. Podem copiar as informações que conseguem consultar, inclusive por ferramentas técnicas. O link é uma credencial compartilhável: não divulgue publicamente; para revogar todos os acessos desse convite, altere active para false em dmFieldInvites no console. O endereço normal continua reservado aos dispositivos já autorizados. O backup administrativo deve ser guardado fora do GitHub.

A conexão real, as regras implantadas e a sincronização em novos aparelhos ainda precisam ser testadas. Validação local de sintaxe JavaScript realizada. Após reiniciar offline, a nova versão necessita reconectar para verificar a autorização antes de registrar novas visitas.
