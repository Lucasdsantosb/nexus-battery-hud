# NEXUS // BATTERY HUD

O NEXUS é um painel local para Windows x64 que consulta o BatteryHub 1.1.0. O intervalo padrão é de 15 segundos. Use **NEXUS.exe** dentro da pasta portátil ou abra **Abrir NEXUS.lnk**. Mantenha os arquivos da pasta portátil juntos.

Na primeira abertura, o painel aparece no monitor secundário, na borda direita. Arraste a faixa discreta no topo para mover o painel. A engrenagem oferece botões para saltar entre os monitores, escolher o intervalo de atualização e controlar o início com o Windows. O Monitor 1 é a tela principal do Windows. A posição e o intervalo são restaurados ao reabrir. Quando o monitor salvo está indisponível, o painel abre na tela principal.

Deixe a pasta portátil em um local definitivo antes de ativar a inicialização com o Windows. Desative essa opção antes de mover a pasta.

## Mini-player

O botão ao lado da engrenagem recolhe o painel e abre o mini-player. A seta do mini-player volta ao painel. Arraste a faixa no topo de qualquer janela para trocar de monitor. O painel e o mini-player guardam suas posições separadamente.

Para testar, abra o mini-player e traga uma janela comum, como o Explorador de Arquivos, para a frente. O mini-player permanece flutuando. Em seguida, abra uma janela no mesmo monitor e pressione **F11**, entre em tela cheia em um vídeo ou inicie uma apresentação. O mini-player se recolhe ao detectar a tela cheia e reaparece ao sair, sem tomar o foco.

No Windows, a janela usa o nível `floating` do Electron. Um auxiliar nativo acompanha o estado da sessão e as janelas que ocupam a tela inteira do monitor do mini-player. Os sinais de apresentação e de Direct3D exclusivo do Windows também suspendem o mini-player. [Electron BrowserWindow](https://www.electronjs.org/docs/latest/api/browser-window/#winsetalwaysontopflag-level-relativelevel) · [Estados de sessão do Windows](https://learn.microsoft.com/en-us/windows/win32/api/shellapi/ne-shellapi-query_user_notification_state)

## Leitura e conexão

- Os cards mostram o percentual. Os anéis e barras passam continuamente do vermelho (0%) ao laranja (25%), amarelo (50%) e verde (100%). Um travessão indica ausência de percentual.
- Com 20% de carga ou menos, o aviso é âmbar. Com 10% ou menos, é vermelho. O painel emite esses avisos para leituras atuais de dispositivos conectados e os suspende durante o carregamento.
- **Status e link dos dispositivos** mostra conexão, via, carregamento e horário da última atualização para cada dispositivo.
- Se o BatteryHub falhar, o painel mantém a última leitura válida com o horário original, sinaliza que está desatualizada e tenta novamente no próximo ciclo.

## Fotos dos dispositivos

Clique na foto de um card do painel principal e selecione um PNG ou JPEG. O hub cria uma miniatura em `assets/devices/custom/` vinculada ao ID do dispositivo e atualiza as duas janelas. Para restaurar a seleção automática, remova a miniatura correspondente dessa pasta. Na versão portátil, os assets ficam em `resources/app/assets/`.

Em `assets/devices/photos.json`, use `byId`, `byName` ou `byModel` para vincular uma foto manualmente, por exemplo `"X11mouse1": "custom/meu-mouse.png"` em `byName`. A foto escolhida pelo seletor tem prioridade. Para dispositivos novos, o tipo e as palavras do nome determinam o render em `assets/devices/categories/`. Se nenhuma imagem abrir, o card mostra a inicial do dispositivo. Reabra após editar o catálogo.

Fotos oficiais de referência incluídas para o [HyperX Cloud III Wireless](https://hyperx.com/products/hyperx-cloud-iii-wireless-gaming-headset?variant=43857988583581) e o [Attack Shark X11](https://attackshark.com/products/attack-shark-x11-wireless-gaming-mouse-charging-dock?variant=48491092246826).

## Desenvolvimento

Na pasta do código, execute os comandos abaixo com Node.js x64 22.12.0 ou superior e npm.

```powershell
npm.cmd ci
npm.cmd run collect
npm.cmd start
```

O comando abaixo gera outra versão portátil.

```powershell
npm.cmd run package:win
```

O resultado fica em `dist/NEXUS` por padrão. A inicialização com Windows pode ser configurada na versão portátil. A distribuição é local e sem assinatura de código.

O `config.json` define o caminho do BatteryHub, os valores iniciais da janela, o intervalo padrão e os limites dos alertas. Para usar a borda esquerda ao escolher um monitor, altere `side` para `left` e reabra o aplicativo. Na versão portátil, o arquivo fica em `resources/app/config.json`. O intervalo escolhido e as posições ficam em `%APPDATA%\NEXUS Battery HUD\preferences.json`.

## Estrutura de módulos

`src/modules/battery/` contém a coleta, a normalização e o catálogo de fotos da bateria. As duas janelas compartilham uma instância e recebem as mesmas leituras. `src/modules/index.js` registra os módulos, publica o estado de cada um e despacha ações registradas. Um futuro módulo pode oferecer um identificador, um método `read`, um método `start(publish)` que devolve uma função de limpeza e as ações que expõe internamente. A interface chama operações específicas pelo preload. Os módulos de rede e sistema são registrados junto ao módulo de bateria.

O auxiliar de tela cheia fica em `native/FullscreenWatch.cs`. Os comandos de desenvolvimento e empacotamento o compilam com o compilador x64 do .NET Framework disponível no Windows. O portátil já inclui o binário compilado.

## Controles rápidos

Use a barra inferior para abrir as configurações, o mini-player ou os controles. A seção de rede lê o estado administrativo e o estado da conexão dos adaptadores físicos. O botão atua no adaptador escolhido pelo GUID. Se o Windows negar permissão, feche o NEXUS e abra o executável como administrador para usar essa ação. Desativar a interface em uso interrompe a conexão por ela.

Os botões de energia consultam os planos instalados e ativam Equilibrado ou Alto desempenho. O modo cafeína mantém a tela e o sistema acordados durante a sessão e libera o bloqueio ao desligar ou sair do app.

Ajuste as cores do tema em `src/renderer/styles.css` e as quatro cores da bateria em `batteryPalette`, em `src/renderer/device-view.js`. As ações nativas ficam em `src/modules/network/` e `src/modules/system/`. Para substituir o ícone do Windows, troque `assets/app/icon.ico` e `assets/app/icon.png` e execute o empacotamento novamente. O script usa o campo `build.win.icon` de `package.json` para gravar o recurso no executável.
