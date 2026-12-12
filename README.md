# NEXUS // BATTERY HUD

O NEXUS é um painel local para Windows x64 que consulta o BatteryHub 1.1.0. O intervalo padrão é de 15 segundos. Use **NEXUS.exe** dentro da pasta portátil ou abra **Abrir NEXUS.lnk**. Mantenha os arquivos da pasta portátil juntos.

Na primeira abertura, o painel aparece no monitor secundário, na borda direita. Arraste a faixa discreta no topo para mover o painel. A engrenagem oferece botões para saltar entre os monitores, escolher o intervalo de atualização e controlar o início com o Windows. O Monitor 1 é a tela principal do Windows. A posição e o intervalo são restaurados ao reabrir. Quando o monitor salvo está indisponível, o painel abre na tela principal.

Deixe a pasta portátil em um local definitivo antes de ativar a inicialização com o Windows. Desative essa opção antes de mover a pasta.

## Mini-player

O botão ao lado da engrenagem recolhe o painel e abre o mini-player. A seta do mini-player volta ao painel. Arraste a faixa no topo de qualquer janela para trocar de monitor. O painel e o mini-player guardam suas posições separadamente.

Para testar, abra o mini-player e traga uma janela comum, como o Explorador de Arquivos, para a frente. O mini-player permanece flutuando. Em seguida, abra uma janela no mesmo monitor e pressione **F11**, entre em tela cheia em um vídeo ou inicie uma apresentação. O mini-player se recolhe ao detectar a tela cheia e reaparece ao sair, sem tomar o foco.

No Windows, a janela usa o nível `floating` do Electron. Um auxiliar nativo acompanha o estado da sessão e as janelas que ocupam a tela inteira do monitor do mini-player. Os sinais de apresentação e de Direct3D exclusivo do Windows também suspendem o mini-player. [Electron BrowserWindow](https://www.electronjs.org/docs/latest/api/browser-window/#winsetalwaysontopflag-level-relativelevel) · [Estados de sessão do Windows](https://learn.microsoft.com/en-us/windows/win32/api/shellapi/ne-shellapi-query_user_notification_state)

## Leitura e conexão

- Os cards mostram o percentual. Os anéis e segmentos são verdes acima de 50%, amarelos de 25% a 50% e vermelhos abaixo de 25%. Um travessão indica ausência de percentual.
- Com 20% de carga ou menos, o aviso é âmbar. Com 10% ou menos, é vermelho. O painel emite esses avisos para leituras atuais de dispositivos conectados e os suspende durante o carregamento.
- **Status e link dos dispositivos** mostra conexão, via, carregamento e horário da última atualização para cada dispositivo.
- Se o BatteryHub falhar, o painel mantém a última leitura válida com o horário original, sinaliza que está desatualizada e tenta novamente no próximo ciclo.

## Fotos dos dispositivos

As fotos ficam em `assets/devices/`. Na versão portátil, use `resources/app/assets/devices/`. Coloque a foto nessa pasta e referencie o nome do arquivo em `photos.json`. O NEXUS procura primeiro pelo nome informado pelo BatteryHub em `byName`, depois pelo modelo em `byModel`, depois pelo tipo em `byType` e, por fim, usa `fallback`. Use apenas o nome do arquivo, com extensão JPG, PNG, WebP, AVIF ou SVG. Reabra o NEXUS depois de editar o catálogo.

Para usar sua foto de um modelo, substitua o arquivo mantendo o mesmo nome ou altere a entrada existente no catálogo. Para mapear um tipo, use a chave informada pelo BatteryHub, como `mouse`, `headset`, `keyboard` ou `gamepad`. A imagem padrão continua disponível se um arquivo mapeado estiver ausente ou corrompido.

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

`src/modules/battery/` contém a coleta, a normalização e o catálogo de fotos da bateria. As duas janelas compartilham uma instância e recebem as mesmas leituras. `src/modules/index.js` registra os módulos, publica o estado de cada um e despacha ações registradas. Um futuro módulo pode oferecer um identificador, um método `read`, um método `start(publish)` que devolve uma função de limpeza e as ações que expõe internamente. A interface chama operações específicas pelo preload. O módulo de bateria é o único registrado nesta versão.

O auxiliar de tela cheia fica em `native/FullscreenWatch.cs`. Os comandos de desenvolvimento e empacotamento o compilam com o compilador x64 do .NET Framework disponível no Windows. O portátil já inclui o binário compilado.
