# DM Field | Novos Negócios — Firebase

## Antes de substituir a versão antiga

1. No celular e no computador, abra o aplicativo atual, entre em **Histórico > Backup JSON** e salve uma cópia de cada dispositivo. Não limpe os dados do navegador.
2. Guarde os backups em uma pasta privada. A base privada `DM-Field-Base-Privada.json`, entregue separadamente, contém os 400 clientes, seus cadastros complementares e as 39 visitas informadas de 03 e 04/12/2026. Ela não contém visitas feitas depois disso.
3. Não publique a base privada nem backups no GitHub. O novo `index.html` não contém os cadastros reais embutidos. Se versões antigas com dados de clientes foram publicadas, revise o histórico do repositório e a exposição anterior com o responsável pelos dados. A mera exclusão dos arquivos atuais não apaga os commits antigos.

## Configurar Firebase (uma vez)

1. Abra https://console.firebase.google.com/ e escolha ou crie um projeto autorizado pela empresa. Em **Configurações do projeto > Geral > Seus aplicativos**, registre um aplicativo Web.
2. Copie o objeto `firebaseConfig` apresentado pelo Firebase. No arquivo `firebase-config.js`, substitua `null` pelo objeto de configuração (não copie a declaração `const firebaseConfig =`). Não coloque senhas ou chaves privadas no repositório.
3. Em **Authentication > Sign-in method**, habilite E-mail/senha. Em **Authentication > Users**, adicione uma conta autorizada e copie o UID. Adicione `andrerepolicomercial-star.github.io` em **Authentication > Settings > Authorized domains**, caso ainda não conste. O domínio não inclui `https://` nem `/DM-field-/`.
4. Crie o banco **Cloud Firestore**, em modo de produção. Na aba **Rules/Regras**, cole o conteúdo de `firestore.rules` e publique. Se reutilizar um projeto que atende outros aplicativos, não sobrescreva suas regras existentes: peça ao administrador para incorporar apenas as regras deste DM Field e revisar os caminhos. O arquivo fornecido bloqueia todos os caminhos não autorizados.
5. Na aba **Data/Dados** do Firestore, crie a coleção `dmFieldMembers` e um documento com ID exatamente igual ao UID do usuário autorizado (campo `active` booleano `true`, por exemplo). As regras verificam a existência desse documento. Repita para cada pessoa autorizada. Remover esse documento revoga o acesso ao banco desta pessoa. Nunca abra leitura/escrita pública.

## Publicar os arquivos

Extraia este ZIP e publique os arquivos de interface, ícones, `manifest.webmanifest`, `sw.js`, `firebase-config.js` e `firebase-sync.js` na raiz do repositório GitHub Pages `DM-field-`. O endereço permanece https://andrerepolicomercial-star.github.io/DM-field-/ . O arquivo `firestore.rules` é destinado ao console Firebase; README é documentação. Não publique o JSON privado. O service worker foi atualizado para substituir o cache antigo. Após publicar, feche as abas antigas e reabra o endereço.

## Migrar os registros anteriores e sincronizar

1. No computador, abra o novo aplicativo. Em **Nuvem e backup**, importe primeiro o backup mais recente do computador/celular (os IDs já existentes são preservados), e depois `DM-Field-Base-Privada.json`. Caso o dispositivo já contenha os registros, a importação preserva os existentes e acrescenta os que faltam. Se os mesmos IDs tiverem versões diferentes em backups de dispositivos distintos, a primeira versão importada prevalece; confira as divergências antes de enviar para a nuvem. Visitas registradas separadamente com IDs diferentes podem continuar duplicadas; confira no Histórico.
2. Entre com o usuário autorizado. Aguarde o status de conexão e clique **Enviar registros locais ausentes na nuvem**. Esse passo cadastra clientes, visitas, Analytics e cadastro complementar sem substituir registros que já existam no Firestore. Registros remotos existentes prevalecem no primeiro carregamento.
3. Confira no computador e depois entre no celular com uma conta autorizada para o mesmo projeto. Ambos recebem as alterações via listener em tempo real. Novos registros, edições e exclusões são sincronizados individualmente. A fila local permanece quando a internet cai. A última gravação aceita prevalece se duas pessoas editarem o mesmo registro simultaneamente; não há mesclagem por campo. Não faça importações simultâneas da mesma base.
4. O estado local continua salvo neste navegador e é exportável. No Chrome/Edge de computador, **Vincular arquivo de backup no PC** permite selecionar um JSON para atualização enquanto o aplicativo estiver aberto e a permissão do arquivo estiver vigente. Reabra/vincule a cada nova sessão se necessário. O aplicativo não grava no computador desligado, nem quando estiver fechado. Se a opção não estiver disponível, use **Baixar backup JSON**. Sair da conta Firebase não apaga o armazenamento local; use somente dispositivos confiáveis. Após salvar o backup, apague dados locais se for deixar de usar um equipamento compartilhado.

## Conferência de rota

A aba Minha rota começa com **Todos os dias**, inclui sábado/domingo, contadores clicáveis da carteira mensal e filtro de visitados, atendidos, não atendidos e sem visita. Confirmações externas são mostradas separadamente e não contam como visita presencial. O cliente pendente mais próximo é exibido com dia de pedido e rota de campo, após autorizar GPS; distância em linha reta. O Dashboard compara os atendimentos das duas carteiras, e indicadores comerciais de Candies permanecem separados. Dados históricos de Spiritz ficam nos registros de atendimento, sem novos indicadores ou ferramentas de negociação de bebidas alcoólicas.

## Limites

Integração preparada e sintaxe validada; não foi conectada a um projeto Firebase real. Teste login, regras, envio, edição, exclusão e uso simultâneo em um projeto autorizado antes de depender da nuvem. A configuração vazia é intencional: o aplicativo não envia dados a nenhum projeto até que você configure e autorize o acesso. Custos e cotas dependem do plano Firebase. Não há integração com o Analytics oficial nem com o banco de compras da empresa.
