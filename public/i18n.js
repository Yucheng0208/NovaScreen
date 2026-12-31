// 介面多語系（執行期翻譯層）
// 原始介面字串一律是繁體中文（zh-TW），這裡以「原字串」當 key 翻成其他語言：
//   - 文字節點、placeholder / title / data-tip / aria-label 屬性
//   - alert() / confirm() / prompt() 的訊息
//   - MutationObserver 監看 document.body，JS 動態產生的畫面也會自動翻譯
// 不翻譯：contenteditable、.stage / .slide 預覽（使用者內容）、input/textarea 的值、版型名稱等使用者命名。
// 含變動部分的字串（數字、檔名…）用下方 RULES 的正規式處理。
// 後台：語言選單自動放在 .bar 的 #status 前面、以及登入卡片（#login .lcard）裡；選擇存在 localStorage 'signage-lang'。
// 大屏：display.html 依 state.settings.lang 呼叫 I18N.setLang(lang, false)（不寫入 localStorage）。
(function () {
  'use strict';
  const LANGS = [['zh-TW', '繁體中文'], ['zh-CN', '简体中文'], ['en', 'English'], ['ja', '日本語'], ['ko', '한국어']];
  const CODES = LANGS.map((l) => l[0]);
  const COL = { 'zh-CN': 0, en: 1, ja: 2, ko: 3 };
  const HTML_LANG = { 'zh-TW': 'zh-Hant', 'zh-CN': 'zh-Hans', en: 'en', ja: 'ja', ko: 'ko' };
  const LS_KEY = 'signage-lang';

  // 'zh-TW 原字串': ['简体中文', 'English', '日本語', '한국어']
  const D = {
    "Android 電視 App": ["Android 电视 App", "Android TV app", "Android TV アプリ", "Android TV 앱"],
    "Android 電視或電視盒（Android 6 以上）可以安裝 App：自動尋找主機、全螢幕播放、開機自動打開。": ["Android 电视或电视盒（Android 6 以上）可以安装 App：自动查找主机、全屏播放、开机自动打开。", "Install the app on an Android TV or TV box (Android 6 or later): it finds the host, plays full-screen and opens when the TV starts.", "Android TV や TV ボックス（Android 6 以降）にアプリを入れると、ホストの自動検索、全画面再生、起動時の自動表示ができます。", "Android TV 또는 TV 박스(Android 6 이상)에 앱을 설치하면 호스트 자동 검색, 전체 화면 재생, 부팅 시 자동 실행이 됩니다."],
    "App 下載網址": ["App 下载网址", "App download address", "アプリのダウンロード URL", "앱 다운로드 주소"],
    "下載": ["下载", "Download", "ダウンロード", "다운로드"],
    "在電視的瀏覽器輸入上方網址下載；電視沒有瀏覽器時，用手機或電腦下載後以 USB 隨身碟安裝。": ["在电视的浏览器输入上方网址下载；电视没有浏览器时，用手机或电脑下载后以 U 盘安装。", "Open the address above in the TV’s browser. If the TV has none, download it on a phone or computer and install it from a USB drive.", "テレビのブラウザで上の URL を開きます。ブラウザがない場合は、スマートフォンや PC でダウンロードし、USB メモリからインストールします。", "TV 브라우저에서 위 주소를 엽니다. 브라우저가 없으면 휴대폰이나 컴퓨터로 내려받아 USB 드라이브로 설치하세요."],
    "安裝": ["安装", "Install", "インストール", "설치"],
    "出現「不明來源」提示時，允許該程式安裝，再打開 NovaScreen。": ["出现「未知来源」提示时，允许该程序安装，再打开 NovaScreen。", "If an “unknown sources” prompt appears, allow the installation, then open NovaScreen.", "「提供元不明のアプリ」と表示されたら許可し、NovaScreen を開きます。", "\"출처를 알 수 없는 앱\" 안내가 나오면 허용한 뒤 NovaScreen을 여세요."],
    "選擇主機並配對": ["选择主机并配对", "Choose the host and pair", "ホストを選んでペアリング", "호스트 선택 및 페어링"],
    "App 會列出找到的主機，選擇後在後台輸入電視上的 6 碼配對碼。": ["App 会列出找到的主机，选择后在后台输入电视上的 6 位配对码。", "The app lists the hosts it finds. Choose yours, then enter the TV’s 6-digit code in the console.", "見つかったホストが表示されます。選択後、テレビに表示された 6 桁のコードを管理画面で入力します。", "앱이 찾은 호스트가 표시됩니다. 선택한 뒤 TV에 표시된 6자리 코드를 관리 화면에 입력하세요."],
    "投影到大屏": ["投影到大屏", "Casting to a screen", "画面への投影", "화면으로 전송하기"],
    "電腦螢幕：到「投影」分頁選擇大屏，按「分享電腦螢幕」。": ["电脑屏幕：到「投影」标签页选择大屏，按「分享电脑屏幕」。", "Computer screen: open the “Cast” tab, choose a screen and press “Share computer screen”.", "PC の画面：「投影」タブで画面を選び、「PC の画面を共有」を押します。", "컴퓨터 화면: \"화면 전송\" 탭에서 화면을 선택하고 \"컴퓨터 화면 공유\"를 누르세요."],
    "照片與影片：電腦、手機、平板都可以，按「投影照片 / 影片」。": ["照片与视频：电脑、手机、平板都可以，按「投影照片 / 视频」。", "Photos and videos: from a computer, phone or tablet, press “Cast a photo / video”.", "写真と動画：PC・スマートフォン・タブレットから「写真 / 動画を投影」を押します。", "사진과 동영상: 컴퓨터, 휴대폰, 태블릿에서 \"사진 / 동영상 전송\"을 누르세요."],
    "iPhone / iPad：在「投影」分頁打開 AirPlay 接收，再從控制中心選擇「螢幕鏡像輸出」。": ["iPhone / iPad：在「投影」标签页打开 AirPlay 接收，再从控制中心选择「屏幕镜像」。", "iPhone / iPad: turn on AirPlay in the “Cast” tab, then choose Screen Mirroring in Control Center.", "iPhone / iPad：「投影」タブで AirPlay 受信を有効にし、コントロールセンターで「画面ミラーリング」を選びます。", "iPhone / iPad: \"화면 전송\" 탭에서 AirPlay 수신을 켠 뒤 제어 센터에서 \"화면 미러링\"을 선택하세요."],
    "這台電腦沒有安裝 UxPlay": ["这台电脑没有安装 UxPlay", "UxPlay is not installed on this computer", "この PC に UxPlay がありません", "이 컴퓨터에 UxPlay가 설치되어 있지 않음"],
    "Mac：請開啟系統內建的 AirPlay 接收器": ["Mac：请开启系统内置的隔空播放接收器", "Mac: turn on the built-in AirPlay Receiver", "Mac：内蔵の AirPlay レシーバーをオンにしてください", "Mac: 내장 AirPlay 수신 모드를 켜세요"],
    "無法分享螢幕": ["无法分享屏幕", "Could not share the screen", "画面を共有できません", "화면을 공유할 수 없습니다"],
    "投影": ["投影", "Cast", "投影", "화면 전송"],
    "把電腦螢幕、照片或影片即時投到指定的大屏，停止後自動恢復輪播。": ["把电脑屏幕、照片或视频即时投到指定的大屏，停止后自动恢复轮播。", "Send a computer screen, photo or video to a chosen screen. The slideshow resumes when you stop.", "PC の画面・写真・動画を選んだ画面に投影します。停止するとスライドに戻ります。", "컴퓨터 화면, 사진, 동영상을 선택한 화면으로 전송합니다. 중지하면 슬라이드가 다시 재생됩니다."],
    "WiFi 投影": ["WiFi 投影", "Cast over WiFi", "WiFi 投影", "WiFi 화면 전송"],
    "選擇要投影的大屏：": ["选择要投影的大屏：", "Choose a screen:", "投影先の画面を選択：", "전송할 화면 선택:"],
    "分享電腦螢幕": ["分享电脑屏幕", "Share computer screen", "PC の画面を共有", "컴퓨터 화면 공유"],
    "投影照片 / 影片": ["投影照片 / 视频", "Cast a photo / video", "写真 / 動画を投影", "사진 / 동영상 전송"],
    "停止投影": ["停止投影", "Stop casting", "投影を停止", "전송 중지"],
    "投影中": ["投影中", "Casting", "投影中", "전송 중"],
    "目前沒有連線中的大屏": ["目前没有连接中的大屏", "No screens are online", "オンラインの画面はありません", "온라인 상태인 화면이 없습니다"],
    "這台大屏改由其他投影使用，你的投影已停止": ["这台大屏改由其他投影使用，你的投影已停止", "Another cast took over this screen, so yours has stopped", "別の投影がこの画面を使用したため、投影を停止しました", "다른 전송이 이 화면을 사용하여 전송이 중지되었습니다"],
    "投影已停止": ["投影已停止", "Casting stopped", "投影を停止しました", "전송이 중지되었습니다"],
    "投影已中斷": ["投影已中断", "Casting was interrupted", "投影が中断されました", "전송이 중단되었습니다"],
    "投影已結束": ["投影已结束", "This cast has ended", "投影は終了しました", "전송이 종료되었습니다"],
    "這台大屏已解除配對，投影已停止": ["这台大屏已解除配对，投影已停止", "The screen was unpaired, so casting stopped", "画面のペアリングが解除されたため、投影を停止しました", "화면 페어링이 해제되어 전송이 중지되었습니다"],
    "這台大屏的瀏覽器不支援螢幕投影，請改用照片 / 影片投影": ["这台大屏的浏览器不支持屏幕投影，请改用照片 / 视频投影", "This screen’s browser cannot show a shared screen. Cast a photo or video instead.", "この画面のブラウザは画面共有に対応していません。写真 / 動画の投影をご利用ください", "이 화면의 브라우저는 화면 공유를 지원하지 않습니다. 사진 / 동영상 전송을 사용하세요"],
    "正在投影螢幕，關閉或重新整理這個分頁就會停止": ["正在投影屏幕，关闭或刷新这个标签页就会停止", "Sharing your screen. Closing or reloading this tab stops it.", "画面を投影中です。このタブを閉じるか再読み込みすると停止します", "화면을 전송 중입니다. 이 탭을 닫거나 새로고침하면 중지됩니다"],
    "大屏沒有回應，請確認大屏的播放網頁是最新版本（重新整理一次）": ["大屏没有响应，请确认大屏的播放网页是最新版本（刷新一次）", "The screen did not respond. Reload its player page to make sure it is up to date.", "画面が応答しません。再生ページを再読み込みして最新版にしてください", "화면이 응답하지 않습니다. 재생 페이지를 새로고침하여 최신 버전인지 확인하세요"],
    "連不到大屏，請確認電腦和大屏在同一個網路": ["连不到大屏，请确认电脑和大屏在同一个网络", "Cannot reach the screen. Make sure the computer and the screen are on the same network.", "画面に接続できません。PC と画面が同じネットワークにあるか確認してください", "화면에 연결할 수 없습니다. 컴퓨터와 화면이 같은 네트워크에 있는지 확인하세요"],
    "連線中斷，正在重新連線…": ["连接中断，正在重新连接…", "Connection lost. Reconnecting…", "接続が切れました。再接続中…", "연결이 끊겼습니다. 다시 연결하는 중…"],
    "連線中…": ["连接中…", "Connecting…", "接続中…", "연결 중…"],
    "上傳中…": ["上传中…", "Uploading…", "アップロード中…", "업로드 중…"],
    "已投影到大屏，按「停止投影」恢復輪播": ["已投影到大屏，按「停止投影」恢复轮播", "Now showing on the screen. Press “Stop casting” to resume the slideshow.", "画面に投影しました。「投影を停止」でスライドに戻ります", "화면에 전송했습니다. \"전송 중지\"를 누르면 슬라이드가 다시 재생됩니다"],
    "手機和平板的瀏覽器不能分享整個螢幕，請用「投影照片 / 影片」；iPhone / iPad 也可以用 AirPlay。": ["手机和平板的浏览器不能分享整个屏幕，请用「投影照片 / 视频」；iPhone / iPad 也可以用 AirPlay。", "Phone and tablet browsers cannot share the whole screen. Use “Cast a photo / video”, or AirPlay on iPhone / iPad.", "スマートフォンやタブレットのブラウザでは画面全体を共有できません。「写真 / 動画を投影」を使うか、iPhone / iPad では AirPlay をご利用ください。", "휴대폰과 태블릿 브라우저는 전체 화면을 공유할 수 없습니다. \"사진 / 동영상 전송\"을 사용하거나 iPhone / iPad에서는 AirPlay를 사용하세요."],
    "瀏覽器規定要用安全連線才能分享螢幕。請打開下面的網址再登入一次；第一次會出現「連線不是私人連線」警告，按「進階」→「繼續前往」即可。": ["浏览器规定要用安全连接才能分享屏幕。请打开下面的网址再登录一次；第一次会出现「连接不是私密连接」警告，按「高级」→「继续前往」即可。", "Browsers only allow screen sharing over a secure connection. Open the address below and sign in again. The first time, a “connection is not private” warning appears: choose “Advanced” → “Proceed”.", "画面共有には安全な接続が必要です。下の URL を開いてもう一度ログインしてください。初回は「接続がプライベートではありません」と表示されるので、「詳細設定」→「アクセスする」を選びます。", "브라우저는 보안 연결에서만 화면 공유를 허용합니다. 아래 주소를 열어 다시 로그인하세요. 처음에는 \"연결이 비공개로 설정되어 있지 않습니다\" 경고가 나타나며, \"고급\" → \"이동\"을 누르면 됩니다."],
    "這個瀏覽器不能分享螢幕，請改用新版的 Chrome、Edge、Firefox 或 Safari。": ["这个浏览器不能分享屏幕，请改用新版的 Chrome、Edge、Firefox 或 Safari。", "This browser cannot share the screen. Use a recent Chrome, Edge, Firefox or Safari.", "このブラウザでは画面を共有できません。最新の Chrome、Edge、Firefox、Safari をご利用ください。", "이 브라우저는 화면을 공유할 수 없습니다. 최신 Chrome, Edge, Firefox 또는 Safari를 사용하세요."],
    "這台大屏目前離線": ["这台大屏目前离线", "This screen is offline", "この画面はオフラインです", "이 화면은 오프라인입니다"],
    "AirPlay（iPhone / iPad / Mac）": ["AirPlay（iPhone / iPad / Mac）", "AirPlay (iPhone / iPad / Mac)", "AirPlay（iPhone / iPad / Mac）", "AirPlay (iPhone / iPad / Mac)"],
    "AirPlay 由接著大屏的電腦接收，所以只有電視盒或智慧大屏內建瀏覽器時不能用，請改用該設備自己的 AirPlay 功能。": ["AirPlay 由接着大屏的电脑接收，所以只有电视盒或智能大屏内置浏览器时不能用，请改用该设备自己的 AirPlay 功能。", "AirPlay is received by the computer connected to the screen. It does not work on TV boxes or smart displays that only have a browser; use the device’s own AirPlay feature there.", "AirPlay は画面に接続した PC が受信します。ブラウザだけの TV ボックスやスマートディスプレイでは使えないため、その機器自体の AirPlay 機能をご利用ください。", "AirPlay는 화면에 연결된 컴퓨터가 수신합니다. 브라우저만 있는 TV 박스나 스마트 디스플레이에서는 사용할 수 없으므로 해당 기기 자체의 AirPlay 기능을 사용하세요."],
    "開啟 AirPlay 接收（主機與 SYNC_FROM 播放端）": ["开启 AirPlay 接收（主机与 SYNC_FROM 播放端）", "Receive AirPlay (host and SYNC_FROM players)", "AirPlay 受信を有効にする（ホストと SYNC_FROM 再生端末）", "AirPlay 수신 켜기 (호스트 및 SYNC_FROM 재생 단말)"],
    "等待連線中": ["等待连接中", "Ready to connect", "接続待ち", "연결 대기 중"],
    "無法啟動": ["无法启动", "Could not start", "起動できません", "시작할 수 없음"],
    "這台主機沒有安裝 UxPlay": ["这台主机没有安装 UxPlay", "UxPlay is not installed on this host", "このホストに UxPlay がありません", "이 호스트에 UxPlay가 설치되어 있지 않음"],
    "AirPlay PIN 碼": ["AirPlay PIN 码", "AirPlay PIN", "AirPlay PIN コード", "AirPlay PIN 번호"],
    "換一組 PIN 碼": ["换一组 PIN 码", "New PIN", "PIN を変更", "PIN 변경"],
    "在 iPhone / iPad 打開控制中心 →「螢幕鏡像輸出」→ 選擇上面的名稱，第一次連線要輸入 PIN 碼。": ["在 iPhone / iPad 打开控制中心 →「屏幕镜像」→ 选择上面的名称，第一次连接要输入 PIN 码。", "On iPhone / iPad, open Control Center → Screen Mirroring and choose the name above. Enter the PIN the first time.", "iPhone / iPad でコントロールセンター →「画面ミラーリング」を開き、上の名前を選びます。初回は PIN の入力が必要です。", "iPhone / iPad에서 제어 센터 → \"화면 미러링\"을 열고 위 이름을 선택하세요. 처음 연결할 때 PIN을 입력해야 합니다."],
    "這台主機是 Mac，不用安裝任何程式：到「系統設定 → 一般 → AirDrop 與接力」打開「AirPlay 接收器」即可，並建議開啟「需要密碼」。": ["这台主机是 Mac，不用安装任何程序：到「系统设置 → 通用 → 隔空投送与接力」打开「隔空播放接收器」即可，并建议开启「需要密码」。", "This host is a Mac, so nothing needs installing: turn on AirPlay Receiver in System Settings → General → AirDrop & Handoff. We recommend also turning on “Require password”.", "このホストは Mac なのでインストールは不要です。「システム設定 → 一般 → AirDrop と Handoff」で「AirPlay レシーバー」をオンにしてください。「パスワードを要求」もおすすめします。", "이 호스트는 Mac이므로 설치할 필요가 없습니다. \"시스템 설정 → 일반 → AirDrop 및 Handoff\"에서 \"AirPlay 수신 모드\"를 켜세요. \"암호 요구\"도 켜는 것이 좋습니다."],
    "接大屏的電腦要先安裝免費的 UxPlay，安裝後會自動啟動：": ["接大屏的电脑要先安装免费的 UxPlay，安装后会自动启动：", "The computer connected to the screen needs the free UxPlay app. It starts automatically once installed:", "画面に接続した PC に無料の UxPlay をインストールしてください。インストール後は自動で起動します：", "화면에 연결된 컴퓨터에 무료 UxPlay를 설치하세요. 설치 후 자동으로 시작됩니다:"],
    "換一組 PIN 碼後，所有裝置都要重新輸入。\n確定更換？": ["换一组 PIN 码后，所有设备都要重新输入。\n确定更换？", "All devices will have to enter the new PIN.\nChange it?", "すべての端末で PIN の再入力が必要になります。\n変更しますか？", "모든 기기에서 새 PIN을 다시 입력해야 합니다.\n변경할까요?"],
    "大屏配對": ["大屏配对", "Pair screens", "画面のペアリング", "화면 페어링"],
    "大屏配對碼": ["大屏配对码", "Pairing code", "ペアリングコード", "페어링 코드"],
    "新的大屏打開播放網址後會顯示 6 碼配對碼。在這裡輸入並取個名稱，就能確定是哪一台設備；配對後才會開始播放。": ["新的大屏打开播放网址后会显示 6 位配对码。在这里输入并取个名称，就能确定是哪一台设备；配对后才会开始播放。", "A new screen shows a 6-digit code when it opens the player address. Enter it here and name the screen so you know exactly which device it is. Playback starts once paired.", "新しい画面で再生 URL を開くと 6 桁のコードが表示されます。ここに入力して名前を付ければ、どの端末かを確実に特定できます。ペアリング後に再生が始まります。", "새 화면에서 재생 주소를 열면 6자리 코드가 표시됩니다. 여기에 입력하고 이름을 붙이면 어떤 기기인지 정확히 알 수 있습니다. 페어링해야 재생이 시작됩니다."],
    "請在後台的「大屏配對」輸入這組數字，配對後會自動開始播放": ["请在后台的「大屏配对」输入这组数字，配对后会自动开始播放", "Enter this code under “Pair screens” in the console. Playback starts automatically once paired.", "管理画面の「画面のペアリング」でこの番号を入力すると、自動的に再生が始まります", "관리 화면의 \"화면 페어링\"에 이 번호를 입력하면 자동으로 재생이 시작됩니다"],
    "第一次使用時，在後台輸入大屏上的 6 碼配對碼": ["首次使用时，在后台输入大屏上的 6 位配对码", "On first use, enter its 6-digit pairing code in the console", "初回のみ、画面に表示された 6 桁のコードを管理画面で入力", "처음 사용할 때 화면의 6자리 페어링 코드를 관리 화면에 입력"],
    "配對大屏": ["配对大屏", "Pair the screen", "画面をペアリング", "화면 페어링하기"],
    "到「大屏配對」分頁，輸入大屏上顯示的 6 碼數字。主機自己的播放視窗不用配對。": ["到「大屏配对」标签页，输入大屏上显示的 6 位数字。主机自己的播放窗口无需配对。", "Open the “Pair screens” tab and enter the 6 digits shown on the screen. The host’s own player window needs no pairing.", "「画面のペアリング」タブで、画面に表示された 6 桁の数字を入力します。ホスト自身の再生ウィンドウはペアリング不要です。", "\"화면 페어링\" 탭에서 화면에 표시된 6자리 숫자를 입력합니다. 호스트 자체의 재생 창은 페어링이 필요 없습니다."],
    "輸入配對碼": ["输入配对码", "Enter pairing code", "コードを入力", "페어링 코드 입력"],
    "大屏上的 6 碼數字": ["大屏上的 6 位数字", "6 digits shown on the screen", "画面に表示された 6 桁の数字", "화면에 표시된 6자리 숫자"],
    "大屏名稱（可留空）": ["大屏名称（可留空）", "Screen name (optional)", "画面の名前（省略可）", "화면 이름 (선택 사항)"],
    "大屏名稱": ["大屏名称", "Screen name", "画面の名前", "화면 이름"],
    "例如：一樓大廳": ["例如：一楼大厅", "e.g. Lobby, 1st floor", "例：1 階ロビー", "예: 1층 로비"],
    "配對": ["配对", "Pair", "ペアリング", "페어링"],
    "已配對的大屏": ["已配对的大屏", "Paired screens", "ペアリング済みの画面", "페어링된 화면"],
    "等待配對": ["等待配对", "Waiting to pair", "ペアリング待ち", "페어링 대기 중"],
    "目前沒有等待配對的大屏": ["目前没有等待配对的大屏", "No screens are waiting", "待機中の画面はありません", "대기 중인 화면이 없습니다"],
    "還沒有配對任何大屏": ["还没有配对任何大屏", "No screens paired yet", "ペアリング済みの画面はまだありません", "아직 페어링된 화면이 없습니다"],
    "主機本身": ["主机本身", "This host", "ホスト自身", "호스트 자체"],
    "不用配對": ["无需配对", "No pairing needed", "ペアリング不要", "페어링 불필요"],
    "不同網段": ["不同网段", "Different subnet", "別のサブネット", "다른 서브넷"],
    "這台設備和主機不在同一個網段，配對前請確認是自己的設備": ["这台设备和主机不在同一个网段，配对前请确认是自己的设备", "This device is on a different subnet from the host. Make sure it is yours before pairing.", "この端末はホストと別のサブネットにあります。ペアリング前に自分の端末か確認してください", "이 기기는 호스트와 다른 서브넷에 있습니다. 페어링 전에 본인의 기기인지 확인하세요"],
    "解除配對": ["解除配对", "Unpair", "ペアリングを解除", "페어링 해제"],
    "已解除配對": ["已解除配对", "Unpaired", "ペアリングを解除しました", "페어링을 해제했습니다"],
    "已更新大屏名稱": ["已更新大屏名称", "Screen renamed", "画面の名前を更新しました", "화면 이름을 변경했습니다"],
    "請輸入大屏上的 6 碼數字": ["请输入大屏上的 6 位数字", "Enter the 6 digits shown on the screen", "画面に表示された 6 桁の数字を入力してください", "화면에 표시된 6자리 숫자를 입력하세요"],
    "請輸入大屏名稱": ["请输入大屏名称", "Enter a screen name", "画面の名前を入力してください", "화면 이름을 입력하세요"],
    "配對碼不正確或已過期，請看大屏上目前顯示的數字": ["配对码不正确或已过期，请看大屏上当前显示的数字", "That code is wrong or has expired. Check the digits currently on the screen.", "コードが正しくないか期限切れです。画面に現在表示されている数字を確認してください", "코드가 올바르지 않거나 만료되었습니다. 화면에 현재 표시된 숫자를 확인하세요"],
    "找不到這台大屏": ["找不到这台大屏", "Screen not found", "この画面が見つかりません", "이 화면을 찾을 수 없습니다"],
    "等待配對的大屏太多，請稍後再試": ["等待配对的大屏太多，请稍后再试", "Too many screens are waiting to pair. Try again shortly.", "ペアリング待ちの画面が多すぎます。しばらくしてからお試しください", "페어링 대기 중인 화면이 너무 많습니다. 잠시 후 다시 시도하세요"],
    "這台是大屏播放端，請改用主機的播放網址": ["这台是大屏播放端，请改用主机的播放网址", "This computer is a player. Use the host’s player address instead.", "この PC は再生端末です。ホストの再生 URL を使用してください", "이 컴퓨터는 재생 단말입니다. 호스트의 재생 주소를 사용하세요"],
    "電腦名稱（IP 變了也不用改，建議給大屏使用）": ["电脑名称（IP 变了也不用改，建议给大屏使用）", "Computer name (keeps working if the IP changes — recommended for the screen)", "コンピューター名（IP が変わっても使える。画面用におすすめ）", "컴퓨터 이름 (IP가 바뀌어도 그대로 사용 가능, 화면용 권장)"],
    "目前使用的網址": ["当前使用的网址", "Address you are using now", "現在使用中の URL", "현재 사용 중인 주소"],
    "主機網路位址已更新": ["主机网络地址已更新", "Host network address updated", "ホストのネットワークアドレスを更新しました", "호스트 네트워크 주소가 업데이트되었습니다"],
    "把「播放網址」輸入到大屏的瀏覽器；「後台網址」給管理者使用。網址會依主機目前的網路狀態自動更新。": ["把「播放网址」输入到大屏的浏览器；「后台网址」给管理者使用。网址会根据主机当前的网络状态自动更新。", "Enter the player address in the screen’s browser; admins use the console address. These update automatically with the host’s current network.", "「再生 URL」を画面のブラウザに入力し、「管理画面 URL」は管理者が使います。URL はホストの現在のネットワーク状態に合わせて自動更新されます。", "\"재생 주소\"는 화면의 브라우저에 입력하고, \"관리 주소\"는 관리자가 사용합니다. 주소는 호스트의 현재 네트워크 상태에 맞춰 자동으로 업데이트됩니다."],
    "系統說明": ["系统说明", "Guide", "システム説明", "시스템 안내"],
    "NovaScreen 由「主機電腦」和「大屏」組成：主機負責存放內容與提供網址，大屏用瀏覽器打開播放網址並全螢幕播放。": ["NovaScreen 由「主机电脑」和「大屏」组成：主机负责存放内容并提供网址，大屏用浏览器打开播放网址并全屏播放。", "NovaScreen has two parts: a host computer that stores the content and serves the web addresses, and the screen, which opens the player address in a browser and plays it full-screen.", "NovaScreen は「ホスト PC」と「画面」で構成されます。ホストがコンテンツを保存して URL を提供し、画面はブラウザで再生 URL を開いて全画面で再生します。", "NovaScreen은 \"호스트 컴퓨터\"와 \"화면\"으로 구성됩니다. 호스트가 콘텐츠를 저장하고 주소를 제공하며, 화면은 브라우저로 재생 주소를 열어 전체 화면으로 재생합니다."],
    "主機電腦（Windows / Mac）": ["主机电脑（Windows / Mac）", "Host computer (Windows / Mac)", "ホスト PC（Windows / Mac）", "호스트 컴퓨터 (Windows / Mac)"],
    "安裝 Node.js 與 NovaScreen，用啟動檔開啟": ["安装 Node.js 与 NovaScreen，用启动文件打开", "Install Node.js and NovaScreen, start it with the launch script", "Node.js と NovaScreen をインストールし、起動ファイルで開く", "Node.js와 NovaScreen을 설치하고 실행 파일로 시작"],
    "保持開機，存放素材、帳號與設定": ["保持开机，存放素材、账号与设置", "Stays on and stores media, accounts and settings", "電源を入れたままにし、素材・アカウント・設定を保存", "항상 켜 두고 미디어, 계정, 설정을 저장"],
    "提供「播放網址」與「後台網址」": ["提供「播放网址」与「后台网址」", "Serves the player and console addresses", "「再生 URL」と「管理画面 URL」を提供", "\"재생 주소\"와 \"관리 주소\"를 제공"],
    "同一個區域網路": ["同一个局域网", "Same local network", "同じ LAN", "같은 로컬 네트워크"],
    "大屏": ["大屏", "Screen", "画面", "화면"],
    "用瀏覽器打開播放網址，設為全螢幕": ["用浏览器打开播放网址，设为全屏", "Opens the player address in a browser, full-screen", "ブラウザで再生 URL を開き、全画面にする", "브라우저로 재생 주소를 열고 전체 화면으로 설정"],
    "內容會存在大屏本機，斷網也照常播放": ["内容会存在大屏本机，断网也照常播放", "Content is cached on the screen and keeps playing offline", "コンテンツは画面側に保存され、オフラインでも再生を継続", "콘텐츠가 화면에 저장되어 오프라인에서도 계속 재생"],
    "不需要安裝任何程式": ["不需要安装任何程序", "Nothing to install", "ソフトのインストールは不要", "아무것도 설치할 필요 없음"],
    "任何電腦或手機": ["任何电脑或手机", "Any computer or phone", "どの PC・スマホでも", "어떤 컴퓨터나 휴대폰이든"],
    "管理者": ["管理者", "Admins", "管理者", "관리자"],
    "用瀏覽器打開後台網址並登入": ["用浏览器打开后台网址并登录", "Open the console address in a browser and sign in", "ブラウザで管理画面 URL を開いてログイン", "브라우저로 관리 주소를 열고 로그인"],
    "編輯內容後按「發佈到大屏」": ["编辑内容后按「发布到大屏」", "Edit content, then press “Publish to screen”", "内容を編集して「画面に配信」を押す", "콘텐츠 편집 후 \"화면에 게시\" 클릭"],
    "大屏約 5 秒內自動更新": ["大屏约 5 秒内自动更新", "The screen updates within about 5 seconds", "約 5 秒で画面が自動更新", "약 5초 안에 화면이 자동 업데이트"],
    "這台主機的網址": ["这台主机的网址", "Addresses of this host", "このホストの URL", "이 호스트의 주소"],
    "把「播放網址」輸入到大屏的瀏覽器；「後台網址」給管理者使用。": ["把「播放网址」输入到大屏的浏览器；「后台网址」给管理者使用。", "Enter the player address in the screen’s browser; admins use the console address.", "「再生 URL」を画面のブラウザに入力し、「管理画面 URL」は管理者が使います。", "\"재생 주소\"는 화면의 브라우저에 입력하고, \"관리 주소\"는 관리자가 사용합니다."],
    "兩種部署方式": ["两种部署方式", "Two ways to deploy", "2 つの導入方法", "두 가지 배포 방식"],
    "方式 A：大屏只有內建瀏覽器（智慧大屏、電視盒）": ["方式 A：大屏只有内置浏览器（智能大屏、电视盒）", "Option A: the screen only has a built-in browser (smart display, TV box)", "方法 A：画面に内蔵ブラウザしかない（スマートディスプレイ・TV ボックス）", "방식 A: 화면에 내장 브라우저만 있음 (스마트 디스플레이, TV 박스)"],
    "找一台會一直開著的 Windows / Mac 電腦當主機，安裝 NovaScreen 並用啟動檔開啟。": ["找一台会一直开着的 Windows / Mac 电脑当主机，安装 NovaScreen 并用启动文件打开。", "Use an always-on Windows / Mac computer as the host; install NovaScreen and start it with the launch script.", "常時起動している Windows / Mac をホストにし、NovaScreen をインストールして起動ファイルで開きます。", "항상 켜져 있는 Windows / Mac 컴퓨터를 호스트로 사용해 NovaScreen을 설치하고 실행 파일로 시작합니다."],
    "在大屏的瀏覽器輸入上方的「播放網址」。": ["在大屏的浏览器输入上方的「播放网址」。", "In the screen’s browser, enter the player address above.", "画面のブラウザに上の「再生 URL」を入力します。", "화면의 브라우저에 위의 \"재생 주소\"를 입력합니다."],
    "把大屏瀏覽器設為全螢幕或 Kiosk 模式，並設為開機自動打開這個網址。": ["把大屏浏览器设为全屏或 Kiosk 模式，并设为开机自动打开这个网址。", "Set the screen’s browser to full-screen or kiosk mode and to open this address on startup.", "画面のブラウザを全画面またはキオスクモードにし、起動時にこの URL を開くよう設定します。", "화면 브라우저를 전체 화면 또는 키오스크 모드로 하고, 부팅 시 이 주소를 열도록 설정합니다."],
    "素材存在主機上；大屏會把內容快取在本機，主機暫時關機或斷線時照常播放。": ["素材存在主机上；大屏会把内容缓存在本机，主机暂时关机或断线时照常播放。", "Media lives on the host; the screen caches it and keeps playing if the host is off or the network drops.", "素材はホストに保存されます。画面側にもキャッシュされるため、ホストの停止や切断中も再生を続けます。", "미디어는 호스트에 저장되며, 화면이 캐시하므로 호스트가 꺼지거나 연결이 끊겨도 계속 재생됩니다."],
    "方式 B：大屏接著一台電腦": ["方式 B：大屏接着一台电脑", "Option B: the screen is connected to a computer", "方法 B：画面に PC が接続されている", "방식 B: 화면에 컴퓨터가 연결됨"],
    "直接在接大屏的那台 Windows / Mac 電腦安裝 NovaScreen。": ["直接在接大屏的那台 Windows / Mac 电脑安装 NovaScreen。", "Install NovaScreen directly on the Windows / Mac computer driving the screen.", "画面につながっている Windows / Mac に直接 NovaScreen をインストールします。", "화면에 연결된 Windows / Mac 컴퓨터에 NovaScreen을 직접 설치합니다."],
    "雙擊啟動檔，會自動用 Chrome 全螢幕播放，並啟用「大屏鎖定」。": ["双击启动文件，会自动用 Chrome 全屏播放，并启用「大屏锁定」。", "Double-click the launch script; it plays full-screen in Chrome and enables Screen Lock.", "起動ファイルをダブルクリックすると Chrome で全画面再生し、「画面ロック」も有効になります。", "실행 파일을 더블클릭하면 Chrome 전체 화면으로 재생되고 \"화면 잠금\"이 켜집니다."],
    "辦公室只要用瀏覽器打開「後台網址」，辦公室電腦不會留下任何檔案。": ["办公室只要用浏览器打开「后台网址」，办公室电脑不会留下任何文件。", "The office just opens the console address in a browser — no files are left on office computers.", "オフィスはブラウザで「管理画面 URL」を開くだけ。オフィスの PC にファイルは残りません。", "사무실에서는 브라우저로 \"관리 주소\"만 열면 되며, 사무실 컴퓨터에는 파일이 남지 않습니다."],
    "最穩定的方式：主機就是大屏本身，完全不依賴其他電腦。": ["最稳定的方式：主机就是大屏本身，完全不依赖其他电脑。", "Most reliable: the host is the screen itself, with no dependency on other computers.", "最も安定した方法：ホストが画面そのものなので、他の PC に依存しません。", "가장 안정적: 호스트가 곧 화면이므로 다른 컴퓨터에 의존하지 않습니다."],
    "部署步驟": ["部署步骤", "Deployment steps", "導入手順", "배포 단계"],
    "安裝 Node.js": ["安装 Node.js", "Install Node.js", "Node.js をインストール", "Node.js 설치"],
    "到 nodejs.org 下載 LTS 版本，安裝在主機電腦上。": ["到 nodejs.org 下载 LTS 版本，安装在主机电脑上。", "Download the LTS version from nodejs.org and install it on the host.", "nodejs.org から LTS 版をダウンロードし、ホスト PC にインストールします。", "nodejs.org에서 LTS 버전을 내려받아 호스트 컴퓨터에 설치합니다."],
    "下載 NovaScreen": ["下载 NovaScreen", "Download NovaScreen", "NovaScreen をダウンロード", "NovaScreen 다운로드"],
    "從 GitHub 下載 ZIP 並解壓縮，放在固定的資料夾。": ["从 GitHub 下载 ZIP 并解压，放在固定的文件夹。", "Download the ZIP from GitHub and extract it to a permanent folder.", "GitHub から ZIP をダウンロードして展開し、決まったフォルダに置きます。", "GitHub에서 ZIP을 내려받아 압축을 풀고 고정된 폴더에 둡니다."],
    "啟動": ["启动", "Start", "起動", "시작"],
    "Windows 雙擊 start-windows.bat，Mac 雙擊 start-mac.command；伺服器視窗不要關閉。": ["Windows 双击 start-windows.bat，Mac 双击 start-mac.command；服务器窗口不要关闭。", "On Windows double-click start-windows.bat, on Mac start-mac.command. Keep the server window open.", "Windows は start-windows.bat、Mac は start-mac.command をダブルクリック。サーバーのウィンドウは閉じないでください。", "Windows는 start-windows.bat, Mac은 start-mac.command를 더블클릭합니다. 서버 창은 닫지 마세요."],
    "允許防火牆": ["允许防火墙", "Allow through the firewall", "ファイアウォールを許可", "방화벽 허용"],
    "Windows 第一次啟動時勾選「私人網路」並允許，其他裝置才連得到。": ["Windows 首次启动时勾选「专用网络」并允许，其他设备才能连接。", "On first start, Windows asks: tick “Private networks” and allow, so other devices can connect.", "Windows の初回起動時に「プライベート ネットワーク」にチェックして許可すると、他の端末から接続できます。", "Windows 첫 실행 시 \"개인 네트워크\"를 체크하고 허용해야 다른 기기가 연결할 수 있습니다."],
    "連接大屏": ["连接大屏", "Connect the screen", "画面を接続", "화면 연결"],
    "在大屏的瀏覽器打開播放網址並全螢幕。": ["在大屏的浏览器打开播放网址并全屏。", "Open the player address in the screen’s browser and go full-screen.", "画面のブラウザで再生 URL を開いて全画面にします。", "화면 브라우저에서 재생 주소를 열고 전체 화면으로 합니다."],
    "登入後台": ["登录后台", "Sign in to the console", "管理画面にログイン", "관리 화면 로그인"],
    "帳號 admin、預設密碼 a12345678，第一次登入必須改成自己的密碼。": ["账号 admin、默认密码 a12345678，首次登录必须改成自己的密码。", "Username admin, default password a12345678 — you must set your own password at first sign-in.", "ユーザー名 admin、初期パスワード a12345678。初回ログイン時に自分のパスワードへの変更が必要です。", "아이디 admin, 기본 비밀번호 a12345678 — 첫 로그인 때 자신의 비밀번호로 바꿔야 합니다."],
    "開機自動啟動": ["开机自动启动", "Start on boot", "起動時に自動開始", "부팅 시 자동 시작"],
    "把啟動檔加入 Windows「啟動」資料夾或 Mac「登入項目」，並關閉睡眠。": ["把启动文件加入 Windows「启动」文件夹或 Mac「登录项」，并关闭睡眠。", "Add the launch script to the Windows Startup folder or Mac Login Items, and turn off sleep.", "起動ファイルを Windows の「スタートアップ」フォルダか Mac の「ログイン項目」に追加し、スリープをオフにします。", "실행 파일을 Windows \"시작프로그램\" 폴더나 Mac \"로그인 항목\"에 추가하고 절전을 끕니다."],
    "小提醒": ["小提醒", "Tips", "ヒント", "팁"],
    "主機、大屏、管理者的電腦要在同一個網路；不需要網際網路。": ["主机、大屏、管理者的电脑要在同一个网络；不需要互联网。", "The host, screen and admin devices must be on the same network; no internet is needed.", "ホスト・画面・管理者の端末は同じネットワークに接続してください。インターネットは不要です。", "호스트, 화면, 관리자 기기는 같은 네트워크에 있어야 하며 인터넷은 필요 없습니다."],
    "主機若有公開 IP，請改掉預設密碼，並在啟動檔設定 ADMIN_IPS 限制可管理的電腦。": ["主机若有公网 IP，请改掉默认密码，并在启动文件设置 ADMIN_IPS 限制可管理的电脑。", "If the host has a public IP, change the default password and set ADMIN_IPS in the launch script to restrict who can manage it.", "ホストにグローバル IP がある場合は、初期パスワードを変更し、起動ファイルの ADMIN_IPS で管理できる PC を制限してください。", "호스트에 공인 IP가 있다면 기본 비밀번호를 바꾸고, 실행 파일의 ADMIN_IPS로 관리 가능한 컴퓨터를 제한하세요."],
    "備份：複製主機資料夾裡的 data 資料夾即可。": ["备份：复制主机文件夹里的 data 文件夹即可。", "Backup: just copy the data folder inside the host’s NovaScreen folder.", "バックアップ：ホストのフォルダ内の data フォルダをコピーするだけです。", "백업: 호스트 폴더 안의 data 폴더만 복사하면 됩니다."],
    "完整說明請看專案的 README。": ["完整说明请看项目的 README。", "See the project README for full documentation.", "詳しくはプロジェクトの README をご覧ください。", "전체 안내는 프로젝트 README를 참고하세요."],
    "播放網址（給大屏）": ["播放网址（给大屏）", "Player address (for the screen)", "再生 URL（画面用）", "재생 주소 (화면용)"],
    "後台網址（給管理者）": ["后台网址（给管理者）", "Console address (for admins)", "管理画面 URL（管理者用）", "관리 주소 (관리자용)"],
    "已複製": ["已复制", "Copied", "コピーしました", "복사됨"],
    "複製": ["复制", "Copy", "コピー", "복사"],
    "變更密碼 | NovaScreen 星耀視界": ["修改密码 | NovaScreen 星耀视界", "Change password | NovaScreen", "パスワード変更 | NovaScreen", "비밀번호 변경 | NovaScreen"],
    "新密碼（至少 6 個字）": ["新密码（至少 6 个字符）", "New password (at least 6 characters)", "新しいパスワード（6 文字以上）", "새 비밀번호 (6자 이상)"],
    "設定新密碼並進入": ["设置新密码并进入", "Set new password and continue", "新しいパスワードを設定して開始", "새 비밀번호 설정 후 들어가기"],
    "第一次登入，請設定新密碼": ["首次登录，请设置新密码", "First sign-in: set a new password", "初回ログイン：新しいパスワードを設定してください", "첫 로그인: 새 비밀번호를 설정하세요"],
    "改用其他帳號登入": ["改用其他账号登录", "Sign in with another account", "別のアカウントでログイン", "다른 계정으로 로그인"],
    "尚未變更密碼": ["尚未修改密码", "Password not changed yet", "パスワード未変更", "비밀번호 미변경"],
    "下次登入時必須變更密碼": ["下次登录时必须修改密码", "Must change password at next sign-in", "次回ログイン時にパスワード変更が必要", "다음 로그인 시 비밀번호 변경 필요"],
    "重設為預設密碼": ["重置为默认密码", "Reset to default password", "初期パスワードにリセット", "기본 비밀번호로 재설정"],
    "每位同事用自己的帳號登入，離職時刪除即可。新帳號與重設後的密碼都是預設密碼 a12345678，第一次登入時必須變更。": ["每位同事用自己的账号登录，离职时删除即可。新账号与重置后的密码都是默认密码 a12345678，首次登录时必须修改。", "Each colleague signs in with their own account; delete it when they leave. New and reset accounts use the default password a12345678 and must change it at first sign-in.", "同僚ごとに自分のアカウントでログインし、退職時は削除してください。新規・リセット後のパスワードは初期パスワード a12345678 で、初回ログイン時に変更が必要です。", "동료마다 자기 계정으로 로그인하고, 퇴사 시 삭제하세요. 새 계정과 재설정된 계정은 기본 비밀번호 a12345678을 사용하며 첫 로그인 때 변경해야 합니다."],
    "請先變更密碼": ["请先修改密码", "Please change your password first", "先にパスワードを変更してください", "먼저 비밀번호를 변경하세요"],
    "不能使用預設密碼，請換一組": ["不能使用默认密码，请换一个", "You can’t use the default password — choose another", "初期パスワードは使えません。別のものにしてください", "기본 비밀번호는 사용할 수 없습니다. 다른 비밀번호를 입력하세요"],
    "要改自己的密碼，請用上方的「變更密碼」": ["要修改自己的密码，请使用上方的「修改密码」", "To change your own password, use “Change password” above", "自分のパスワードは上の「パスワードを変更」で変更してください", "내 비밀번호는 위의 \"비밀번호 변경\"을 사용하세요"],
    "外觀": ["外观", "Appearance", "外観", "모양"],
    "配色": ["配色", "Color theme", "カラー", "색상"],
    "跟隨系統": ["跟随系统", "System", "システム", "시스템"],
    "淺色": ["浅色", "Light", "ライト", "라이트"],
    "深色": ["深色", "Dark", "ダーク", "다크"],
    "外觀與配色": ["外观与配色", "Appearance & colors", "外観とカラー", "모양 및 색상"],
    "Nova 紫": ["Nova 紫", "Nova violet", "Nova パープル", "Nova 보라"],
    "海洋藍": ["海洋蓝", "Ocean blue", "オーシャンブルー", "오션 블루"],
    "翡翠綠": ["翡翠绿", "Emerald", "エメラルド", "에메랄드"],
    "夕陽橘": ["夕阳橙", "Sunset orange", "サンセットオレンジ", "선셋 오렌지"],
    "玫瑰粉": ["玫瑰粉", "Rose", "ローズ", "로즈"],
    // 帳號、登入、轉場（後續新增）
    "建立管理帳號 | NovaScreen 星耀視界": ["创建管理账号 | NovaScreen 星耀视界", "Create admin account | NovaScreen", "管理アカウント作成 | NovaScreen", "관리 계정 만들기 | NovaScreen"],
    "登入 | NovaScreen 星耀視界": ["登录 | NovaScreen 星耀视界", "Sign in | NovaScreen", "ログイン | NovaScreen", "로그인 | NovaScreen"],
    "編輯設計 | NovaScreen 星耀視界": ["编辑设计 | NovaScreen 星耀视界", "Designer | NovaScreen", "デザイン編集 | NovaScreen", "디자인 편집 | NovaScreen"],
    "再輸入一次密碼": ["再输入一次密码", "Confirm password", "パスワード（確認）", "비밀번호 확인"],
    "建立並進入": ["创建并进入", "Create and continue", "作成して開始", "만들고 들어가기"],
    "請輸入帳號": ["请输入账号", "Please enter a username", "ユーザー名を入力してください", "아이디를 입력하세요"],
    "請輸入密碼": ["请输入密码", "Please enter a password", "パスワードを入力してください", "비밀번호를 입력하세요"],
    "第一次使用：建立管理帳號": ["首次使用：创建管理账号", "First run: create an admin account", "初回設定：管理アカウントを作成", "처음 사용: 관리 계정 만들기"],
    "這個帳號可以管理大屏內容，之後也能再新增同事的帳號。": ["这个账号可以管理大屏内容，之后也能再新增同事的账号。", "This account manages the screen content. You can add accounts for colleagues later.", "このアカウントで画面の内容を管理できます。あとから同僚のアカウントも追加できます。", "이 계정으로 화면 콘텐츠를 관리할 수 있으며, 나중에 동료 계정도 추가할 수 있습니다."],
    "請輸入帳號與密碼。": ["请输入账号与密码。", "Enter your username and password.", "ユーザー名とパスワードを入力してください。", "아이디와 비밀번호를 입력하세요."],
    "顯示密碼": ["显示密码", "Show password", "パスワードを表示", "비밀번호 표시"],
    "隱藏密碼": ["隐藏密码", "Hide password", "パスワードを隠す", "비밀번호 숨기기"],
    "至少 6 個字": ["至少 6 个字符", "At least 6 characters", "6 文字以上", "6자 이상"],
    "太短（至少 6 個字）": ["太短（至少 6 个字符）", "Too short (at least 6 characters)", "短すぎます（6 文字以上）", "너무 짧음 (6자 이상)"],
    "強度：弱": ["强度：弱", "Strength: weak", "強度：弱", "강도: 약함"],
    "強度：中": ["强度：中", "Strength: fair", "強度：中", "강도: 보통"],
    "強度：強": ["强度：强", "Strength: strong", "強度：強", "강도: 강함"],
    "再輸入一次新密碼": ["再输入一次新密码", "Repeat the new password", "新しいパスワード（確認）", "새 비밀번호 다시 입력"],
    "確認新密碼": ["确认新密码", "Confirm new password", "新しいパスワード（確認）", "새 비밀번호 확인"],
    "請輸入目前密碼": ["请输入当前密码", "Please enter your current password", "現在のパスワードを入力してください", "현재 비밀번호를 입력하세요"],
    "兩次輸入的新密碼不一樣": ["两次输入的新密码不一致", "The new passwords don’t match", "新しいパスワードが一致しません", "새 비밀번호가 일치하지 않습니다"],
    "新密碼不能和目前密碼一樣": ["新密码不能与当前密码相同", "The new password must differ from the current one", "新しいパスワードは現在のものと別にしてください", "새 비밀번호는 현재 비밀번호와 달라야 합니다"],
    "密碼已更新，其他裝置需要重新登入": ["密码已更新，其他设备需要重新登录", "Password updated. Other devices will need to sign in again", "パスワードを更新しました。ほかの端末は再ログインが必要です", "비밀번호가 변경되었습니다. 다른 기기는 다시 로그인해야 합니다"],
    "目前登入的帳號": ["当前登录的账号", "Signed in as", "ログイン中のアカウント", "현재 로그인한 계정"],
    "後台帳號": ["后台账号", "Accounts", "管理アカウント", "관리 계정"],
    "每位同事用自己的帳號登入，離職時刪除即可。": ["每位同事用自己的账号登录，离职时删除即可。", "Give each colleague their own account; delete it when they leave.", "同僚ごとにアカウントを作成し、退職時は削除してください。", "동료마다 계정을 만들고, 퇴사 시 삭제하세요."],
    "新帳號名稱": ["新账号名称", "New username", "新しいユーザー名", "새 아이디"],
    "新帳號的密碼（至少 6 個字）": ["新账号的密码（至少 6 个字符）", "Password for the new account (6+ characters)", "新しいアカウントのパスワード（6 文字以上）", "새 계정 비밀번호 (6자 이상)"],
    "新增帳號": ["新增账号", "Add account", "アカウントを追加", "계정 추가"],
    "你": ["你", "You", "あなた", "나"],
    "刪除這個帳號": ["删除这个账号", "Delete this account", "このアカウントを削除", "이 계정 삭제"],
    "請輸入帳號名稱": ["请输入账号名称", "Please enter a username", "ユーザー名を入力してください", "아이디를 입력하세요"],
    "變更自己的密碼、管理同事帳號。全部帳號都忘記密碼時，刪除大屏電腦上的 data/auth.json，重新打開後台即可重新建立。": ["修改自己的密码、管理同事账号。所有账号都忘记密码时，删除大屏电脑上的 data/auth.json，重新打开后台即可重新创建。", "Change your password and manage colleagues’ accounts. If every password is lost, delete data/auth.json on the screen computer and reopen the console to start over.", "自分のパスワード変更と同僚アカウントの管理。全員がパスワードを忘れた場合は、画面側 PC の data/auth.json を削除して管理画面を開き直すと再作成できます。", "내 비밀번호 변경 및 동료 계정 관리. 모든 비밀번호를 잊었다면 화면 PC의 data/auth.json을 삭제하고 관리 화면을 다시 열면 새로 만들 수 있습니다."],
    "你還在使用預設密碼。": ["你还在使用默认密码。", "You’re still using the default password.", "まだ初期パスワードのままです。", "아직 기본 비밀번호를 사용 중입니다."],
    "同一個網路裡知道預設密碼的人都能登入，請盡快更改。": ["同一网络里知道默认密码的人都能登录，请尽快修改。", "Anyone on this network who knows it can sign in — please change it soon.", "同じネットワークで初期パスワードを知っている人は誰でもログインできます。早めに変更してください。", "같은 네트워크에서 기본 비밀번호를 아는 사람은 누구나 로그인할 수 있으니 빨리 변경하세요."],
    "立即更改": ["立即修改", "Change now", "今すぐ変更", "지금 변경"],
    "擦除": ["擦除", "Wipe", "ワイプ", "와이프"],
    "模糊淡入": ["模糊淡入", "Blur", "ぼかし", "블러"],
    "翻轉": ["翻转", "Flip", "フリップ", "플립"],
    "由下升起": ["由下升起", "Rise", "下から上昇", "아래에서 올라오기"],
    "隨機（每次不同）": ["随机（每次不同）", "Random (changes each time)", "ランダム（毎回変わる）", "무작위 (매번 다름)"],
    "圖片動態": ["图片动态", "Image motion", "画像の動き", "이미지 움직임"],
    "圖片緩慢推移放大": ["图片缓慢推移放大", "Slow pan & zoom on images", "画像をゆっくりズーム", "이미지 천천히 확대·이동"],
    "錯誤太多次，請 60 秒後再試": ["错误次数过多，请 60 秒后再试", "Too many attempts. Try again in 60 seconds", "失敗が多すぎます。60 秒後に再試行してください", "시도 횟수가 너무 많습니다. 60초 후 다시 시도하세요"],
    // ---------- 品牌 / 頂部列 ----------
    'NovaScreen 星耀視界 · 發佈後台': ['NovaScreen 星耀视界 · 发布后台', 'NovaScreen · Publishing Console', 'NovaScreen · 配信管理', 'NovaScreen · 게시 관리'],
    '發佈後台 | NovaScreen 星耀視界': ['发布后台 | NovaScreen 星耀视界', 'Publishing Console | NovaScreen', '配信管理 | NovaScreen', '게시 관리 | NovaScreen'],
    '播放端 | NovaScreen 星耀視界': ['播放端 | NovaScreen 星耀视界', 'Player | NovaScreen', '再生端末 | NovaScreen', '재생 화면 | NovaScreen'],
    'NovaScreen 星耀視界': ['NovaScreen 星耀视界', 'NovaScreen', 'NovaScreen', 'NovaScreen'],
    '星耀視界': ['星耀视界', '', '', ''],
    '發佈後台': ['发布后台', 'Publishing Console', '配信管理', '게시 관리'],
    '載入中…': ['加载中…', 'Loading…', '読み込み中…', '불러오는 중…'],
    '大屏已鎖定': ['大屏已锁定', 'Screen locked', 'スクリーンをロック中', '화면 잠금됨'],
    '已解除鎖定': ['已解除锁定', 'Unlocked', 'ロック解除済み', '잠금 해제됨'],
    '鎖定中：大屏播放視窗關掉會自動重開。按這裡解除，才能關閉大屏網站': ['锁定中：大屏播放窗口关闭后会自动重新打开。点这里解除，才能关闭大屏网站', 'Locked: the player window reopens automatically if closed. Click to unlock so the display site can be closed.', 'ロック中：再生ウィンドウを閉じても自動で再表示されます。ここを押して解除すると、スクリーンのサイトを閉じられます。', '잠금 중: 재생 창을 닫으면 자동으로 다시 열립니다. 여기를 눌러 해제해야 화면 사이트를 닫을 수 있습니다.'],
    '已解除：現在可以關閉大屏網站（Alt+F4）。按這裡重新鎖定': ['已解除：现在可以关闭大屏网站（Alt+F4）。点这里重新锁定', 'Unlocked: the display site can now be closed (Alt+F4). Click to lock again.', '解除中：スクリーンのサイトを閉じられます（Alt+F4）。ここを押すと再ロックします。', '해제됨: 이제 화면 사이트를 닫을 수 있습니다(Alt+F4). 여기를 눌러 다시 잠급니다.'],
    '解除鎖定後，大屏的播放視窗就可以被關閉。\n確定解除？': ['解除锁定后，大屏的播放窗口就可以被关闭。\n确定解除？', 'After unlocking, the player window on the screen can be closed.\nUnlock now?', 'ロックを解除すると、スクリーンの再生ウィンドウを閉じられるようになります。\n解除しますか？', '잠금을 해제하면 화면의 재생 창을 닫을 수 있습니다.\n해제할까요?'],
    '發佈到大屏': ['发布到大屏', 'Publish to screen', 'スクリーンに配信', '화면에 게시'],
    '大屏已是最新': ['大屏已是最新', 'Screen is up to date', 'スクリーンは最新です', '화면이 최신 상태'],
    '輪播網站': ['轮播网站', 'Player URL', '再生サイト', '재생 사이트'],
    '大屏尚未連線': ['大屏尚未连接', 'No screen connected yet', 'スクリーン未接続', '연결된 화면 없음'],
    '已更新': ['已更新', 'up to date', '更新済み', '업데이트됨'],
    '更新中': ['更新中', 'updating', '更新中', '업데이트 중'],
    '離線': ['离线', 'offline', 'オフライン', '오프라인'],
    // 分頁
    '輪播內容': ['轮播内容', 'Content', 'コンテンツ', '콘텐츠'],
    '播放與大小': ['播放与尺寸', 'Playback & Size', '再生とサイズ', '재생 및 크기'],
    '畫面資訊': ['画面信息', 'Overlays', '画面情報', '화면 정보'],
    '我的版型': ['我的版式', 'My Layouts', 'マイレイアウト', '내 레이아웃'],
    '補位頁': ['补位页', 'Fillers', '補充ページ', '채움 페이지'],
    // 狀態
    '編輯中…': ['编辑中…', 'Editing…', '編集中…', '편집 중…'],
    '草稿已儲存（尚未發佈）': ['草稿已保存（尚未发布）', 'Draft saved (not published)', '下書きを保存しました（未配信）', '임시 저장됨(아직 게시 안 됨)'],
    '已同步': ['已同步', 'Synced', '同期済み', '동기화됨'],
    '儲存失敗': ['保存失败', 'Save failed', '保存に失敗しました', '저장 실패'],
    '已發佈 ✓ 大屏約 5 秒內更新': ['已发布 ✓ 大屏约 5 秒内更新', 'Published ✓ Screens update within ~5 seconds', '配信しました ✓ 約 5 秒でスクリーンに反映されます', '게시됨 ✓ 약 5초 안에 화면이 업데이트됩니다'],
    '發佈失敗': ['发布失败', 'Publish failed', '配信に失敗しました', '게시 실패'],
    '有尚未發佈的草稿': ['有尚未发布的草稿', 'There are unpublished changes', '未配信の下書きがあります', '게시되지 않은 임시 저장본이 있습니다'],
    '連不到主機': ['连不到主机', 'Cannot reach the host', 'ホストに接続できません', '호스트에 연결할 수 없음'],
    '請重新登入': ['请重新登录', 'Please sign in again', 'もう一度ログインしてください', '다시 로그인하세요'],
    '上傳失敗': ['上传失败', 'Upload failed', 'アップロードに失敗しました', '업로드 실패'],
    '從網址下載中…': ['从网址下载中…', 'Downloading from URL…', 'URL からダウンロード中…', 'URL에서 다운로드 중…'],
    '沒有加入任何檔案': ['没有添加任何文件', 'No files were added', 'ファイルは追加されませんでした', '추가된 파일이 없습니다'],
    '無法載入 PDF 轉換元件（需要網路一次，或把 pdf.js 放進 public/vendor/）': ['无法加载 PDF 转换组件（需要联网一次，或把 pdf.js 放进 public/vendor/）', 'Could not load the PDF converter (needs internet once, or put pdf.js in public/vendor/)', 'PDF 変換コンポーネントを読み込めません（一度ネット接続が必要、または pdf.js を public/vendor/ に置いてください）', 'PDF 변환 구성 요소를 불러올 수 없습니다(한 번 인터넷 연결이 필요하거나 pdf.js를 public/vendor/에 넣으세요)'],
    '不支援這個格式': ['不支持这个格式', 'This format is not supported', 'この形式には対応していません', '지원하지 않는 형식입니다'],

    // ---------- 新增內容 ----------
    '新增內容': ['添加内容', 'Add content', 'コンテンツを追加', '콘텐츠 추가'],
    '新增或修改後會先存成草稿，按右上角「發佈到大屏」才會更新大屏。': ['添加或修改后会先存为草稿，点右上角「发布到大屏」才会更新大屏。', 'Changes are saved as a draft first. Click “Publish to screen” (top right) to update the screens.', '追加・変更はまず下書きとして保存されます。右上の「スクリーンに配信」を押すとスクリーンが更新されます。', '추가하거나 수정한 내용은 먼저 임시 저장되며, 오른쪽 위의 「화면에 게시」를 눌러야 화면이 업데이트됩니다.'],
    '文字廣告': ['文字广告', 'Text ad', 'テキスト広告', '텍스트 광고'],
    '打字＋純色底': ['打字＋纯色背景', 'Text on a solid background', '文字＋単色背景', '글자 + 단색 배경'],
    '上傳檔案': ['上传文件', 'Upload files', 'ファイルをアップロード', '파일 업로드'],
    '圖片、影片、PDF、簡報': ['图片、视频、PDF、演示文稿', 'Images, videos, PDF, slides', '画像・動画・PDF・スライド', '이미지, 동영상, PDF, 프레젠테이션'],
    '多張切割': ['多图拼接', 'Split screen', '分割表示', '분할 화면'],
    '2～3 張排在同一頁': ['2～3 张排在同一页', '2–3 images on one page', '2～3 枚を 1 ページに', '한 페이지에 2~3장'],
    '網頁': ['网页', 'Web page', 'Web ページ', '웹 페이지'],
    '直接顯示網址內容': ['直接显示网址内容', 'Show a website directly', 'URL の内容をそのまま表示', 'URL 내용을 그대로 표시'],
    '把檔案拖曳到這裡，或按 Ctrl+V / ⌘V 貼上': ['把文件拖到这里，或按 Ctrl+V / ⌘V 粘贴', 'Drag files here, or paste with Ctrl+V / ⌘V', 'ここにファイルをドラッグ、または Ctrl+V / ⌘V で貼り付け', '파일을 여기로 끌어 놓거나 Ctrl+V / ⌘V로 붙여 넣으세요'],
    '圖片 PNG · JPG · GIF · WebP　影片 MP4 · WebM · MOV　PDF　簡報 PPT · PPTX · Keynote · ODP（每一頁變成一張）': ['图片 PNG · JPG · GIF · WebP　视频 MP4 · WebM · MOV　PDF　演示文稿 PPT · PPTX · Keynote · ODP（每一页变成一张）', 'Images PNG · JPG · GIF · WebP　Videos MP4 · WebM · MOV　PDF　Slides PPT · PPTX · Keynote · ODP (each page becomes one slide)', '画像 PNG · JPG · GIF · WebP　動画 MP4 · WebM · MOV　PDF　スライド PPT · PPTX · Keynote · ODP（1 ページずつ 1 枚に）', '이미지 PNG · JPG · GIF · WebP　동영상 MP4 · WebM · MOV　PDF　프레젠테이션 PPT · PPTX · Keynote · ODP(페이지마다 한 장)'],
    '每張各自一頁': ['每张各自一页', 'One page per file', '1 枚ずつ別ページ', '한 장씩 각각 페이지'],
    '合併成一頁（切割）': ['合并成一页（拼接）', 'Combine into one page (split)', '1 ページにまとめる（分割）', '한 페이지로 합치기(분할)'],
    '版型': ['版式', 'Layout', 'レイアウト', '레이아웃'],
    '貼上網址：圖片 / 影片 / PDF / 簡報，或一般網頁（自動抓封面圖）': ['粘贴网址：图片 / 视频 / PDF / 演示文稿，或一般网页（自动抓取封面图）', 'Paste a URL: image / video / PDF / slides, or a web page (its cover image is used)', 'URL を貼り付け：画像 / 動画 / PDF / スライド、または通常の Web ページ（カバー画像を自動取得）', 'URL 붙여 넣기: 이미지 / 동영상 / PDF / 프레젠테이션 또는 일반 웹 페이지(대표 이미지 자동 가져오기)'],
    '從網址加入': ['从网址添加', 'Add from URL', 'URL から追加', 'URL로 추가'],
    '自動': ['自动', 'Auto', '自動', '자동'],

    // ---------- 輪播清單 ----------
    '輪播清單': ['轮播列表', 'Playlist', '再生リスト', '재생 목록'],
    '依順序播放。按住卡片左上角': ['按顺序播放。按住卡片左上角', 'Plays in order. Hold the', '順番に再生します。カード左上の', '순서대로 재생됩니다. 카드 왼쪽 위의'],
    '拖曳調整順序；每頁可各自設定停留秒數（留空＝用預設）。': ['拖动调整顺序；每页可各自设置停留秒数（留空＝用默认）。', 'handle at the top-left of a card and drag to reorder. Each page can have its own duration (blank = default).', 'をドラッグして並べ替え。ページごとに表示秒数を設定できます（空欄＝既定値）。', '을(를) 끌어 순서를 바꿉니다. 페이지마다 표시 시간을 따로 정할 수 있습니다(비워 두면 기본값).'],
    '還沒有內容，大屏目前顯示彩條測試圖。': ['还没有内容，大屏目前显示彩条测试图。', 'No content yet — the screen is showing the color-bar test card.', 'まだコンテンツがありません。スクリーンにはカラーバーのテスト画面が表示されています。', '아직 콘텐츠가 없어 화면에 컬러 바 테스트 화면이 표시됩니다.'],
    '單張': ['单张', 'Single', '1 枚', '단일'],
    '播放': ['播放', 'Play', '再生', '재생'],
    '秒': ['秒', 's', '秒', '초'],
    '播完': ['播完', 'to end', '再生終了まで', '끝까지'],
    '停留秒數（留空＝影片播完才換）': ['停留秒数（留空＝视频播完才切换）', 'Duration in seconds (blank = until the video ends)', '表示秒数（空欄＝動画の再生終了まで）', '표시 시간(초)(비워 두면 동영상이 끝날 때까지)'],
    '停留秒數（留空＝用預設）': ['停留秒数（留空＝用默认）', 'Duration in seconds (blank = default)', '表示秒数（空欄＝既定値）', '표시 시간(초)(비워 두면 기본값)'],
    '按住拖曳調整順序': ['按住拖动调整顺序', 'Hold and drag to reorder', 'ドラッグして並べ替え', '길게 눌러 끌어서 순서 변경'],
    '這一頁是否顯示跑馬燈': ['这一页是否显示跑马灯', 'Show the ticker on this page', 'このページでテロップを表示', '이 페이지에 티커 표시'],
    '複製這一頁': ['复制这一页', 'Duplicate this page', 'このページを複製', '이 페이지 복제'],
    '刪除這一頁': ['删除这一页', 'Delete this page', 'このページを削除', '이 페이지 삭제'],
    '確定刪除這一頁？': ['确定删除这一页？', 'Delete this page?', 'このページを削除しますか？', '이 페이지를 삭제할까요?'],
    '底色': ['背景色', 'Background', '背景色', '배경색'],
    '圖片顯示': ['图片显示', 'Image fit', '画像の表示', '이미지 표시'],
    '填滿（可能裁切）': ['填满（可能裁切）', 'Fill (may crop)', '全体に表示（切り抜きあり）', '채우기(잘릴 수 있음)'],
    '完整顯示（留邊）': ['完整显示（留边）', 'Fit (may letterbox)', '全体を表示（余白あり）', '전체 표시(여백 있음)'],
    '網址': ['网址', 'URL', 'URL', 'URL'],
    '縮放 %': ['缩放 %', 'Zoom %', 'ズーム %', '확대/축소 %'],
    '網頁需要大屏能上網；離線時會自動跳過。部分網站（Google、Facebook、YouTube 主站等）禁止被嵌入，預覽若是空白就是被擋。': ['网页需要大屏能上网；离线时会自动跳过。部分网站（Google、Facebook、YouTube 主站等）禁止被嵌入，预览若是空白就是被拦截了。', 'Web pages need internet on the screen and are skipped while offline. Some sites (Google, Facebook, the YouTube home page, etc.) block embedding — a blank preview means it is blocked.', 'Web ページはスクリーンのネット接続が必要で、オフライン時は自動でスキップされます。一部のサイト（Google、Facebook、YouTube 本体など）は埋め込みを禁止しており、プレビューが空白ならブロックされています。', '웹 페이지는 화면이 인터넷에 연결되어 있어야 하며 오프라인일 때는 건너뜁니다. 일부 사이트(Google, Facebook, YouTube 메인 등)는 삽입을 막으므로 미리보기가 비어 있으면 차단된 것입니다.'],
    '編輯設計': ['编辑设计', 'Edit design', 'デザインを編集', '디자인 편집'],
    '移除這張': ['移除这张', 'Remove this image', 'この画像を削除', '이 이미지 제거'],
    '大圖': ['大图', 'Large', '大きい画像', '큰 이미지'],
    '拖曳調整位置': ['拖动调整位置', 'Drag to reposition', 'ドラッグして位置を変更', '끌어서 위치 변경'],
    '拖曳調整大小': ['拖动调整大小', 'Drag to resize', 'ドラッグしてサイズを変更', '끌어서 크기 조절'],
    '在上方預覽拖曳白色邊界線調整大小': ['在上方预览中拖动白色分界线调整大小', 'Drag the white dividers in the preview above to resize', '上のプレビューで白い境界線をドラッグしてサイズを調整', '위 미리보기에서 흰색 경계선을 끌어 크기를 조절하세요'],
    '恢復等分': ['恢复等分', 'Reset to equal sizes', '均等に戻す', '균등 분할로 되돌리기'],
    '存成版型': ['存为版式', 'Save as layout', 'レイアウトとして保存', '레이아웃으로 저장'],
    '套用版型': ['套用版式', 'Apply layout', 'レイアウトを適用', '레이아웃 적용'],
    '— 選擇 —': ['— 选择 —', '— Select —', '— 選択 —', '— 선택 —'],
    '再加圖（變成切割）': ['再加图（变成拼接）', 'Add images (becomes split)', '画像を追加（分割表示に）', '이미지 추가(분할 화면으로)'],
    '加圖片': ['加图片', 'Add images', '画像を追加', '이미지 추가'],
    '切割方式': ['拼接方式', 'Split layout', '分割方法', '분할 방식'],
    '間距': ['间距', 'Gap', '間隔', '간격'],
    '自動（橫屏左右、直屏上下）': ['自动（横屏左右、竖屏上下）', 'Auto (side by side on landscape, stacked on portrait)', '自動（横画面は左右、縦画面は上下）', '자동(가로 화면은 좌우, 세로 화면은 상하)'],
    '左右排': ['左右排列', 'Side by side', '左右に並べる', '좌우 배치'],
    '上下排': ['上下排列', 'Stacked', '上下に並べる', '상하 배치'],
    '一大多小': ['一大多小', 'One large + small', '大 1 枚＋小', '큰 것 하나 + 작은 것'],
    '格狀': ['网格', 'Grid', 'グリッド', '격자'],

    // ---------- 富文字 / 字級 ----------
    '特小': ['特小', 'Tiny', '極小', '아주 작게'],
    '小': ['小', 'Small', '小', '작게'],
    '中': ['中', 'Medium', '中', '중간'],
    '標準': ['标准', 'Normal', '標準', '보통'],
    '大': ['大', 'Large', '大', '크게'],
    '特大': ['特大', 'X-Large', '特大', '아주 크게'],
    '超大': ['超大', 'Huge', '超特大', '최대'],
    '字級（先選取文字；或先點圖片）': ['字号（先选取文字；或先点图片）', 'Font size (select text first, or click an image)', '文字サイズ（先に文字を選択、または画像をクリック）', '글자 크기(먼저 글자를 선택하거나 이미지를 클릭)'],
    '字級…': ['字号…', 'Size…', 'サイズ…', '크기…'],
    '字級': ['字号', 'Font size', '文字サイズ', '글자 크기'],
    '文字顏色（先選取文字）': ['文字颜色（先选取文字）', 'Text color (select text first)', '文字色（先に文字を選択）', '글자 색(먼저 글자를 선택)'],
    '縮小選取文字': ['缩小选中文字', 'Shrink selected text', '選択した文字を縮小', '선택한 글자 축소'],
    '放大選取文字': ['放大选中文字', 'Enlarge selected text', '選択した文字を拡大', '선택한 글자 확대'],
    '粗體': ['粗体', 'Bold', '太字', '굵게'],
    '底線': ['下划线', 'Underline', '下線', '밑줄'],
    '插入圖片': ['插入图片', 'Insert image', '画像を挿入', '이미지 삽입'],
    '插入圖示': ['插入图标', 'Insert icon', 'アイコンを挿入', '아이콘 삽입'],
    '清除選取文字的格式': ['清除选中文字的格式', 'Clear formatting of selected text', '選択した文字の書式をクリア', '선택한 글자 서식 지우기'],

    // ---------- 版型 ----------
    '版型名稱': ['版式名称', 'Layout name', 'レイアウト名', '레이아웃 이름'],
    '改名': ['重命名', 'Rename', '名前を変更', '이름 바꾸기'],
    '刪除版型': ['删除版式', 'Delete layout', 'レイアウトを削除', '레이아웃 삭제'],
    '還沒有版型。在「多張切割」頁調好邊界後按「存成版型」。': ['还没有版式。在「多图拼接」页调好分界后点「存为版式」。', 'No layouts yet. Adjust the dividers on a “Split screen” page, then click “Save as layout”.', 'レイアウトはまだありません。「分割表示」ページで境界を調整して「レイアウトとして保存」を押してください。', '아직 레이아웃이 없습니다. 「분할 화면」 페이지에서 경계를 조절한 뒤 「레이아웃으로 저장」을 누르세요.'],
    '在「多張切割」頁拖曳邊界調好後按「存成版型」，之後新增多張時可直接套用。': ['在「多图拼接」页拖动分界调好后点「存为版式」，之后添加多张时可直接套用。', 'On a “Split screen” page, drag the dividers into place and click “Save as layout”; you can then apply it when adding multiple images.', '「分割表示」ページで境界をドラッグして調整し「レイアウトとして保存」を押すと、複数枚を追加するときにそのまま適用できます。', '「분할 화면」 페이지에서 경계를 끌어 조절한 뒤 「레이아웃으로 저장」을 누르면, 이후 여러 장을 추가할 때 바로 적용할 수 있습니다.'],

    // ---------- 播放設定 ----------
    '播放設定': ['播放设置', 'Playback', '再生設定', '재생 설정'],
    '轉場效果、每頁秒數與開機測試圖。': ['转场效果、每页秒数与开机测试图。', 'Transitions, seconds per page and the startup test card.', '切り替え効果、ページごとの秒数、起動時のテスト画面。', '전환 효과, 페이지당 시간, 시작 테스트 화면.'],
    '每頁秒數': ['每页秒数', 'Seconds per page', 'ページごとの秒数', '페이지당 초'],
    '轉場效果': ['转场效果', 'Transition', '切り替え効果', '전환 효과'],
    '淡入淡出': ['淡入淡出', 'Fade', 'フェード', '페이드'],
    '左右滑動': ['左右滑动', 'Slide', 'スライド', '슬라이드'],
    '縮放淡入': ['缩放淡入', 'Zoom', 'ズーム', '줌'],
    '直接切換': ['直接切换', 'None (cut)', '切り替えのみ', '바로 전환'],
    '轉場秒數': ['转场秒数', 'Transition seconds', '切り替え秒数', '전환 시간(초)'],
    '順序': ['顺序', 'Order', '順序', '순서'],
    '隨機播放': ['随机播放', 'Shuffle', 'ランダム再生', '무작위 재생'],
    '開機測試圖秒數（0=不顯示）': ['开机测试图秒数（0=不显示）', 'Startup test card seconds (0 = off)', '起動テスト画面の秒数（0＝表示しない）', '시작 테스트 화면 시간(초)(0=표시 안 함)'],
    '大屏名稱（測試圖上）': ['大屏名称（测试图上）', 'Screen name (on test card)', 'スクリーン名（テスト画面に表示）', '화면 이름(테스트 화면에 표시)'],
    '大屏 1': ['大屏 1', 'Screen 1', 'スクリーン 1', '화면 1'],
    '大屏顯示語言': ['大屏显示语言', 'Screen language', 'スクリーンの表示言語', '화면 표시 언어'],
    // 輪播大小
    '輪播大小': ['轮播尺寸', 'Player size', '再生サイズ', '재생 크기'],
    '一般大屏選「全螢幕」即可；LED 特殊解析度或只用畫面一部分時選「自訂」。': ['一般大屏选「全屏」即可；LED 特殊分辨率或只用画面一部分时选「自定义」。', 'For most screens choose “Full screen”; choose “Custom” for unusual LED resolutions or when only part of the display is used.', '通常のスクリーンは「フルスクリーン」で OK。特殊な解像度の LED や画面の一部だけを使う場合は「カスタム」を選びます。', '일반 화면은 「전체 화면」을 선택하면 됩니다. LED 특수 해상도이거나 화면 일부만 쓸 때는 「사용자 지정」을 선택하세요.'],
    '模式': ['模式', 'Mode', 'モード', '모드'],
    '全螢幕（自動符合大屏）': ['全屏（自动适配大屏）', 'Full screen (fits the display)', 'フルスクリーン（スクリーンに自動で合わせる）', '전체 화면(화면에 자동 맞춤)'],
    '自訂像素大小': ['自定义像素尺寸', 'Custom pixel size', 'ピクセルサイズを指定', '사용자 지정 픽셀 크기'],
    '寬 px': ['宽 px', 'Width px', '幅 px', '너비 px'],
    '高 px': ['高 px', 'Height px', '高さ px', '높이 px'],
    '離左邊 px': ['距左边 px', 'Left offset px', '左から px', '왼쪽 여백 px'],
    '離上面 px': ['距上边 px', 'Top offset px', '上から px', '위쪽 여백 px'],
    '常用': ['常用', 'Presets', 'よく使う', '자주 사용'],
    'Full HD 橫': ['Full HD 横', 'Full HD landscape', 'Full HD 横', 'Full HD 가로'],
    '4K 橫': ['4K 横', '4K landscape', '4K 横', '4K 가로'],
    'Full HD 直': ['Full HD 竖', 'Full HD portrait', 'Full HD 縦', 'Full HD 세로'],
    'LED 長條': ['LED 长条', 'LED strip', 'LED 横長', 'LED 띠형'],
    '預覽比例': ['预览比例', 'Preview aspect', 'プレビュー比率', '미리보기 비율'],
    '16:9 橫式': ['16:9 横屏', '16:9 landscape', '16:9 横', '16:9 가로'],
    '9:16 直式': ['9:16 竖屏', '9:16 portrait', '9:16 縦', '9:16 세로'],
    '21:9 超寬': ['21:9 超宽', '21:9 ultrawide', '21:9 ウルトラワイド', '21:9 울트라와이드'],
    '32:9 雙拼': ['32:9 双拼', '32:9 dual', '32:9 2 面', '32:9 듀얼'],
    '輪播會自動填滿大屏整個畫面（任何解析度、橫式或直式都可以）。下方的「預覽比例」只影響後台預覽的形狀。': ['轮播会自动填满大屏整个画面（任何分辨率、横屏或竖屏都可以）。下方的「预览比例」只影响后台预览的形状。', 'The player fills the whole display automatically (any resolution, landscape or portrait). “Preview aspect” below only changes the shape of the previews here.', '再生画面はスクリーン全体に自動で広がります（解像度・縦横を問いません）。下の「プレビュー比率」は管理画面のプレビューの形だけに影響します。', '재생 화면은 화면 전체를 자동으로 채웁니다(해상도, 가로/세로 무관). 아래의 「미리보기 비율」은 관리 화면 미리보기 모양에만 영향을 줍니다.'],
    // 帳號
    '帳號與安全': ['账号与安全', 'Account & Security', 'アカウントとセキュリティ', '계정 및 보안'],
    '變更後台密碼。忘記密碼時，刪除主機上的 data/auth.json 後重新開後台即可重設。': ['修改后台密码。忘记密码时，删除主机上的 data/auth.json 后重新打开后台即可重设。', 'Change the console password. If you forget it, delete data/auth.json on the host and reopen the console to set a new one.', '管理画面のパスワードを変更します。忘れた場合は、ホストの data/auth.json を削除して管理画面を開き直すと再設定できます。', '관리 화면 비밀번호를 변경합니다. 비밀번호를 잊었다면 호스트의 data/auth.json을 삭제하고 관리 화면을 다시 열어 재설정하세요.'],
    '目前密碼': ['当前密码', 'Current password', '現在のパスワード', '현재 비밀번호'],
    '新密碼（至少 4 個字）': ['新密码（至少 4 个字符）', 'New password (at least 4 characters)', '新しいパスワード（4 文字以上）', '새 비밀번호(4자 이상)'],
    '新密碼': ['新密码', 'New password', '新しいパスワード', '새 비밀번호'],
    '密碼已更新 ✓': ['密码已更新 ✓', 'Password updated ✓', 'パスワードを更新しました ✓', '비밀번호가 변경되었습니다 ✓'],
    '變更密碼': ['修改密码', 'Change password', 'パスワードを変更', '비밀번호 변경'],
    '登出': ['退出登录', 'Sign out', 'ログアウト', '로그아웃'],

    // ---------- 畫面資訊 ----------
    '疊在輪播上方一直顯示，例如時間、日期、天氣、店名或跑馬燈。天氣需要大屏能上網，離線時自動隱藏。': ['叠加在轮播上方持续显示，例如时间、日期、天气、店名或跑马灯。天气需要大屏能上网，离线时自动隐藏。', 'Always shown on top of the playlist — e.g. time, date, weather, store name or a ticker. Weather needs internet on the screen and hides itself while offline.', '再生中の画面に常に重ねて表示します（時刻・日付・天気・店名・テロップなど）。天気はスクリーンのネット接続が必要で、オフライン時は自動で非表示になります。', '재생 화면 위에 항상 겹쳐 표시됩니다(시간, 날짜, 날씨, 매장명, 티커 등). 날씨는 화면이 인터넷에 연결되어 있어야 하며 오프라인일 때는 자동으로 숨겨집니다.'],
    '預覽（天氣為即時資料，抓不到時顯示示意）': ['预览（天气为实时数据，获取不到时显示示例）', 'Preview (weather is live; sample data is shown if unavailable)', 'プレビュー（天気はリアルタイム。取得できない場合はサンプル表示）', '미리보기(날씨는 실시간 데이터이며, 가져오지 못하면 예시로 표시)'],
    '時鐘': ['时钟', 'Clock', '時計', '시계'],
    '日期': ['日期', 'Date', '日付', '날짜'],
    '天氣': ['天气', 'Weather', '天気', '날씨'],
    '文字': ['文字', 'Text', 'テキスト', '텍스트'],
    '跑馬燈': ['跑马灯', 'Ticker', 'テロップ', '티커'],
    '還沒有畫面資訊，按上方按鈕新增。': ['还没有画面信息，点上方按钮添加。', 'No overlays yet — use the buttons above to add one.', '画面情報はまだありません。上のボタンで追加してください。', '아직 화면 정보가 없습니다. 위 버튼으로 추가하세요.'],
    '左上': ['左上', 'Top left', '左上', '왼쪽 위'],
    '上方置中': ['上方居中', 'Top center', '上中央', '위 가운데'],
    '右上': ['右上', 'Top right', '右上', '오른쪽 위'],
    '左下': ['左下', 'Bottom left', '左下', '왼쪽 아래'],
    '下方置中': ['下方居中', 'Bottom center', '下中央', '아래 가운데'],
    '右下': ['右下', 'Bottom right', '右下', '오른쪽 아래'],
    '下方（橫向）': ['下方（横向）', 'Bottom (horizontal)', '下（横）', '아래(가로)'],
    '上方（橫向）': ['上方（横向）', 'Top (horizontal)', '上（横）', '위(가로)'],
    '左邊（直向）': ['左边（竖向）', 'Left (vertical)', '左（縦）', '왼쪽(세로)'],
    '右邊（直向）': ['右边（竖向）', 'Right (vertical)', '右（縦）', '오른쪽(세로)'],
    '本機時區（大屏電腦）': ['本机时区（大屏电脑）', 'Local time zone (screen PC)', 'ローカルのタイムゾーン（スクリーンの PC）', '로컬 시간대(화면 PC)'],
    '台北 UTC+8': ['台北 UTC+8', 'Taipei UTC+8', '台北 UTC+8', '타이베이 UTC+8'],
    '上海 UTC+8': ['上海 UTC+8', 'Shanghai UTC+8', '上海 UTC+8', '상하이 UTC+8'],
    '香港 UTC+8': ['香港 UTC+8', 'Hong Kong UTC+8', '香港 UTC+8', '홍콩 UTC+8'],
    '新加坡 UTC+8': ['新加坡 UTC+8', 'Singapore UTC+8', 'シンガポール UTC+8', '싱가포르 UTC+8'],
    '東京 UTC+9': ['东京 UTC+9', 'Tokyo UTC+9', '東京 UTC+9', '도쿄 UTC+9'],
    '首爾 UTC+9': ['首尔 UTC+9', 'Seoul UTC+9', 'ソウル UTC+9', '서울 UTC+9'],
    '曼谷 UTC+7': ['曼谷 UTC+7', 'Bangkok UTC+7', 'バンコク UTC+7', '방콕 UTC+7'],
    '胡志明市 UTC+7': ['胡志明市 UTC+7', 'Ho Chi Minh City UTC+7', 'ホーチミン UTC+7', '호찌민 UTC+7'],
    '印度 UTC+5:30': ['印度 UTC+5:30', 'India UTC+5:30', 'インド UTC+5:30', '인도 UTC+5:30'],
    '杜拜 UTC+4': ['迪拜 UTC+4', 'Dubai UTC+4', 'ドバイ UTC+4', '두바이 UTC+4'],
    '倫敦': ['伦敦', 'London', 'ロンドン', '런던'],
    '巴黎': ['巴黎', 'Paris', 'パリ', '파리'],
    '柏林': ['柏林', 'Berlin', 'ベルリン', '베를린'],
    '紐約': ['纽约', 'New York', 'ニューヨーク', '뉴욕'],
    '芝加哥': ['芝加哥', 'Chicago', 'シカゴ', '시카고'],
    '洛杉磯': ['洛杉矶', 'Los Angeles', 'ロサンゼルス', '로스앤젤레스'],
    '多倫多': ['多伦多', 'Toronto', 'トロント', '토론토'],
    '聖保羅': ['圣保罗', 'São Paulo', 'サンパウロ', '상파울루'],
    '雪梨': ['悉尼', 'Sydney', 'シドニー', '시드니'],
    '奧克蘭': ['奥克兰', 'Auckland', 'オークランド', '오클랜드'],
    'UTC 世界協調時間': ['UTC 协调世界时', 'UTC (Coordinated Universal Time)', 'UTC 協定世界時', 'UTC 협정 세계시'],
    '24 小時 時:分': ['24 小时 时:分', '24-hour HH:MM', '24 時間 時:分', '24시간 시:분'],
    '24 小時 時:分:秒': ['24 小时 时:分:秒', '24-hour HH:MM:SS', '24 時間 時:分:秒', '24시간 시:분:초'],
    '上午 / 下午': ['上午 / 下午', '上午 / 下午 (Chinese AM/PM)', '上午 / 下午（中国語の午前/午後）', '上午 / 下午(중국어 오전/오후)'],
    '年/月/日（週）': ['年/月/日（周）', 'Y/M/D (weekday)', '年/月/日（曜日）', '년/월/일(요일)'],
    '中文完整': ['中文完整', 'Chinese, full', '中国語（フル）', '중국어 전체'],
    '月日（週）': ['月日（周）', 'Month day (weekday), Chinese', '月日（曜日）', '월일(요일)'],
    '民國': ['民国纪年', 'ROC (Minguo) year', '民国紀元', '민국 연호'],
    '月/日': ['月/日', 'M/D', '月/日', '월/일'],
    '英文': ['英文', 'English', '英語', '영어'],
    '日期＋時間': ['日期＋时间', 'Date + time', '日付＋時刻', '날짜 + 시간'],
    '格式': ['格式', 'Format', '形式', '형식'],
    '時區': ['时区', 'Time zone', 'タイムゾーン', '시간대'],
    '標籤（可留空）': ['标签（可留空）', 'Label (optional)', 'ラベル（空欄可）', '라벨(선택 사항)'],
    '例如：台北、東京': ['例如：台北、东京', 'e.g. Taipei, Tokyo', '例：台北、東京', '예: 타이베이, 도쿄'],
    '輸入文字': ['输入文字', 'Enter text', 'テキストを入力', '텍스트 입력'],
    '跑馬燈內容（一行一則）': ['跑马灯内容（一行一条）', 'Ticker messages (one per line)', 'テロップの内容（1 行に 1 件）', '티커 내용(한 줄에 하나)'],
    '例如：\n全館八折\n營業時間 10:00–22:00': ['例如：\n全场八折\n营业时间 10:00–22:00', 'e.g.\n20% off everything\nOpen 10:00–22:00', '例：\n全品 20% オフ\n営業時間 10:00–22:00', '예:\n전 품목 20% 할인\n영업시간 10:00–22:00'],
    '速度': ['速度', 'Speed', '速度', '속도'],
    '區隔 LOGO': ['分隔 LOGO', 'Separator logo', '区切りロゴ', '구분 로고'],
    '未設定（用圓點）': ['未设置（用圆点）', 'Not set (uses a dot)', '未設定（ドットを使用）', '설정 안 됨(점 사용)'],
    '更換 LOGO': ['更换 LOGO', 'Change logo', 'ロゴを変更', '로고 변경'],
    '上傳 LOGO（建議去背 PNG）': ['上传 LOGO（建议透明背景 PNG）', 'Upload logo (transparent PNG recommended)', 'ロゴをアップロード（背景透過 PNG 推奨）', '로고 업로드(투명 배경 PNG 권장)'],
    '移除 LOGO': ['移除 LOGO', 'Remove logo', 'ロゴを削除', '로고 제거'],
    '輸入城市，如 台中': ['输入城市，如 台中', 'Enter a city, e.g. Taichung', '都市名を入力（例：台中）', '도시 입력(예: 타이중)'],
    '選擇地點…': ['选择地点…', 'Choose a place…', '場所を選択…', '장소 선택…'],
    '找不到': ['找不到', 'Not found', '見つかりません', '찾을 수 없음'],
    '查詢地點需要網路': ['查询地点需要联网', 'Place search needs an internet connection', '場所の検索にはネット接続が必要です', '장소를 검색하려면 인터넷이 필요합니다'],
    '未設定': ['未设置', 'not set', '未設定', '설정 안 됨'],
    '搜尋地點': ['搜索地点', 'Search place', '場所を検索', '장소 검색'],
    '顯示': ['显示', 'Show', '表示', '표시'],
    '刪除': ['删除', 'Delete', '削除', '삭제'],
    '位置': ['位置', 'Position', '位置', '위치'],
    '大小': ['大小', 'Size', 'サイズ', '크기'],
    '文字色': ['文字色', 'Text color', '文字色', '글자 색'],
    '底色透明度': ['背景透明度', 'Background opacity', '背景の不透明度', '배경 불투명도'],

    // ---------- 補位頁 ----------
    '純色補位頁': ['纯色补位页', 'Solid-color filler pages', '単色の補充ページ', '단색 채움 페이지'],
    '公告少於「最少頁數」時，會自動用純色頁平均穿插補滿；多個顏色會輪流使用。完全沒有內容時大屏顯示彩條測試圖。': ['公告少于「最少页数」时，会自动用纯色页平均穿插补满；多个颜色会轮流使用。完全没有内容时大屏显示彩条测试图。', 'When there are fewer pages than “Minimum pages”, solid-color pages are inserted evenly to fill the gap; multiple colors take turns. With no content at all, the screen shows the color-bar test card.', 'お知らせが「最少ページ数」に満たない場合、単色ページを均等に挟んで補います。複数の色は順番に使われます。コンテンツがまったくない場合はカラーバーのテスト画面を表示します。', '공지가 「최소 페이지 수」보다 적으면 단색 페이지를 고르게 끼워 넣어 채웁니다. 여러 색은 번갈아 사용됩니다. 콘텐츠가 전혀 없으면 컬러 바 테스트 화면이 표시됩니다.'],
    '移除顏色': ['移除颜色', 'Remove color', '色を削除', '색 제거'],
    '新增顏色': ['添加颜色', 'Add color', '色を追加', '색 추가'],
    '最少頁數': ['最少页数', 'Minimum pages', '最少ページ数', '최소 페이지 수'],
    '底色（可多個輪流）': ['背景色（可多个轮流）', 'Background colors (rotate)', '背景色（複数を順番に）', '배경색(여러 색 순환)'],
    '補位頁標題': ['补位页标题', 'Filler title', '補充ページのタイトル', '채움 페이지 제목'],
    '例如：歡迎光臨': ['例如：欢迎光临', 'e.g. Welcome', '例：いらっしゃいませ', '예: 어서 오세요'],
    '補位頁內文': ['补位页正文', 'Filler body text', '補充ページの本文', '채움 페이지 본문'],
    '可留空': ['可留空', 'Optional', '空欄可', '비워 둘 수 있음'],

    // ---------- 登入 ----------
    '密碼': ['密码', 'Password', 'パスワード', '비밀번호'],
    '再輸入一次': ['再输入一次', 'Enter again', 'もう一度入力', '다시 입력'],
    '兩次輸入的密碼不一樣': ['两次输入的密码不一致', 'The passwords do not match', '入力したパスワードが一致しません', '두 비밀번호가 일치하지 않습니다'],
    '第一次使用：設定管理密碼': ['首次使用：设置管理密码', 'First run: set an admin password', '初回設定：管理パスワードを設定', '처음 사용: 관리자 비밀번호 설정'],
    '登入發佈後台': ['登录发布后台', 'Sign in to the console', '配信管理にログイン', '게시 관리에 로그인'],
    '之後進後台都需要這組密碼（至少 4 個字），請妥善保存。': ['之后进入后台都需要这个密码（至少 4 个字符），请妥善保存。', 'You will need this password (at least 4 characters) to sign in from now on — keep it safe.', '今後管理画面に入るときはこのパスワード（4 文字以上）が必要です。大切に保管してください。', '앞으로 관리 화면에 들어갈 때 이 비밀번호(4자 이상)가 필요하니 잘 보관하세요.'],
    '請輸入管理密碼。': ['请输入管理密码。', 'Enter the admin password.', '管理パスワードを入力してください。', '관리자 비밀번호를 입력하세요.'],
    '設定並進入': ['设置并进入', 'Set and continue', '設定して開始', '설정하고 들어가기'],
    '登入': ['登录', 'Sign in', 'ログイン', '로그인'],
    '帳號': ['账号', 'Username', 'アカウント', '계정'],

    // ---------- 設計器 ----------
    '文字方塊': ['文本框', 'Text box', 'テキストボックス', '텍스트 상자'],
    '圖片': ['图片', 'Image', '画像', '이미지'],
    '圖示': ['图标', 'Icon', 'アイコン', '아이콘'],
    '色塊': ['色块', 'Shape', '図形', '도형'],
    '背景顏色': ['背景颜色', 'Background color', '背景色', '배경색'],
    '字級（編輯中：套用到選取的字）': ['字号（编辑中：套用到选中的字）', 'Font size (while editing: applies to selected text)', '文字サイズ（編集中：選択した文字に適用）', '글자 크기(편집 중: 선택한 글자에 적용)'],
    '縮小（選取的字或整個方塊）': ['缩小（选中的字或整个文本框）', 'Smaller (selected text or whole box)', '縮小（選択した文字またはボックス全体）', '축소(선택한 글자 또는 상자 전체)'],
    '縮小': ['缩小', 'Smaller', '縮小', '축소'],
    '放大（選取的字或整個方塊）': ['放大（选中的字或整个文本框）', 'Larger (selected text or whole box)', '拡大（選択した文字またはボックス全体）', '확대(선택한 글자 또는 상자 전체)'],
    '放大': ['放大', 'Larger', '拡大', '확대'],
    '文字顏色（編輯中：套用到選取的字）': ['文字颜色（编辑中：套用到选中的字）', 'Text color (while editing: applies to selected text)', '文字色（編集中：選択した文字に適用）', '글자 색(편집 중: 선택한 글자에 적용)'],
    '靠左': ['左对齐', 'Align left', '左揃え', '왼쪽 정렬'],
    '置中': ['居中', 'Center', '中央揃え', '가운데 정렬'],
    '靠右': ['右对齐', 'Align right', '右揃え', '오른쪽 정렬'],
    '在文字中插入圖片': ['在文字中插入图片', 'Insert image in text', '文字の中に画像を挿入', '글자 사이에 이미지 삽입'],
    '顏色': ['颜色', 'Color', '色', '색'],
    '圓角': ['圆角', 'Corner radius', '角丸', '모서리 둥글기'],
    '完整顯示': ['完整显示', 'Fit', '全体を表示', '전체 표시'],
    '填滿裁切': ['填满裁切', 'Fill (crop)', '全体に表示（切り抜き）', '채우기(자르기)'],
    '換圖片': ['换图片', 'Replace image', '画像を差し替え', '이미지 바꾸기'],
    '透明度': ['透明度', 'Opacity', '不透明度', '불투명도'],
    '旋轉': ['旋转', 'Rotation', '回転', '회전'],
    '水平置中': ['水平居中', 'Center horizontally', '左右中央', '가로 가운데'],
    '垂直置中': ['垂直居中', 'Center vertically', '上下中央', '세로 가운데'],
    '移到最上層': ['移到最上层', 'Bring to front', '最前面へ', '맨 앞으로'],
    '移到最下層': ['移到最下层', 'Send to back', '最背面へ', '맨 뒤로'],
    '複製（Ctrl+D）': ['复制（Ctrl+D）', 'Duplicate (Ctrl+D)', '複製（Ctrl+D）', '복제(Ctrl+D)'],
    '刪除（Delete）': ['删除（Delete）', 'Delete (Delete)', '削除（Delete）', '삭제(Delete)'],
    '復原（Ctrl+Z）': ['撤销（Ctrl+Z）', 'Undo (Ctrl+Z)', '元に戻す（Ctrl+Z）', '실행 취소(Ctrl+Z)'],
    '重做（Ctrl+Y）': ['重做（Ctrl+Y）', 'Redo (Ctrl+Y)', 'やり直し（Ctrl+Y）', '다시 실행(Ctrl+Y)'],
    '點選元素可移動、拖角落改大小；雙擊文字方塊開始打字。': ['点选元素可移动、拖动角落改变大小；双击文本框开始输入。', 'Click an element to move it, drag a corner to resize; double-click a text box to type.', '要素をクリックして移動、角をドラッグしてサイズ変更。テキストボックスをダブルクリックすると入力できます。', '요소를 클릭해 이동하고 모서리를 끌어 크기를 바꿉니다. 텍스트 상자를 더블클릭하면 입력할 수 있습니다.'],
    '打字中：選取部分文字再按字級 / 顏色，只會改那幾個字。點畫布空白處結束。': ['输入中：选取部分文字再按字号 / 颜色，只会改那几个字。点画布空白处结束。', 'Typing: select some text, then size / color changes only those characters. Click an empty spot on the canvas to finish.', '入力中：一部の文字を選択してからサイズ / 色を変えると、その文字だけが変わります。キャンバスの空白をクリックで終了。', '입력 중: 일부 글자를 선택한 뒤 크기 / 색을 바꾸면 그 글자만 바뀝니다. 캔버스 빈 곳을 클릭하면 끝납니다.'],
    '雙擊開始打字；沒選字時按字級 / 顏色會套用整個方塊。': ['双击开始输入；没选字时按字号 / 颜色会套用整个文本框。', 'Double-click to type; with no text selected, size / color applies to the whole box.', 'ダブルクリックで入力開始。文字を選択していないときはサイズ / 色がボックス全体に適用されます。', '더블클릭하면 입력을 시작합니다. 글자를 선택하지 않으면 크기 / 색이 상자 전체에 적용됩니다.'],
    '拖角落等比縮放（按住 Shift 可自由變形）；方向鍵微調位置。': ['拖动角落等比缩放（按住 Shift 可自由变形）；方向键微调位置。', 'Drag a corner to scale proportionally (hold Shift to stretch freely); arrow keys nudge.', '角をドラッグで縦横比を保って拡大縮小（Shift で自由変形）。矢印キーで微調整。', '모서리를 끌면 비율을 유지하며 크기 조절(Shift를 누르면 자유 변형). 방향키로 위치를 미세 조정합니다.'],
    '設計新的文字廣告': ['设计新的文字广告', 'Design a new text ad', '新しいテキスト広告をデザイン', '새 텍스트 광고 디자인'],
    '編輯文字廣告': ['编辑文字广告', 'Edit text ad', 'テキスト広告を編集', '텍스트 광고 편집'],
    '放棄這次的修改？': ['放弃这次的修改？', 'Discard your changes?', '今回の変更を破棄しますか？', '이번 변경 사항을 버릴까요?'],
    '取消': ['取消', 'Cancel', 'キャンセル', '취소'],
    '加入輪播': ['加入轮播', 'Add to playlist', '再生リストに追加', '재생 목록에 추가'],
    '完成': ['完成', 'Done', '完了', '완료'],

    // ---------- 大屏 display.html ----------
    '點一下畫面（或按 F）進入全螢幕': ['点一下画面（或按 F）进入全屏', 'Click the screen (or press F) for full screen', '画面をクリック（または F キー）で全画面表示', '화면을 클릭(또는 F 키)하면 전체 화면'],
    '連不到主機，正在播放最後一次的內容': ['连不到主机，正在播放最后一次的内容', 'Cannot reach the host — playing the last received content', 'ホストに接続できません。最後に受信した内容を再生中', '호스트에 연결할 수 없어 마지막으로 받은 내용을 재생 중'],
    '啟動中…': ['启动中…', 'Starting…', '起動中…', '시작하는 중…'],
    '連線中…（找不到主機，將自動重試）': ['连接中…（找不到主机，将自动重试）', 'Connecting… (host not found, retrying automatically)', '接続中…（ホストが見つかりません。自動で再試行します）', '연결 중…(호스트를 찾을 수 없어 자동으로 다시 시도합니다)'],
    '目前沒有公告內容': ['目前没有公告内容', 'No announcements right now', '現在お知らせはありません', '현재 공지 내용이 없습니다'],

    // ---------- 主機回傳的錯誤訊息（server.js）----------
    '請先登入': ['请先登录', 'Please sign in first', '先にログインしてください', '먼저 로그인하세요'],
    '播放端的鎖定由主機控制': ['播放端的锁定由主机控制', 'The lock on a player is controlled by the host', '再生端末のロックはホストが管理しています', '재생 단말의 잠금은 호스트가 제어합니다'],
    '這台電腦沒有管理權限': ['这台电脑没有管理权限', 'This computer is not allowed to manage', 'このコンピューターには管理権限がありません', '이 컴퓨터에는 관리 권한이 없습니다'],
    '密碼已經設定過了': ['密码已经设置过了', 'A password has already been set', 'パスワードは設定済みです', '비밀번호가 이미 설정되어 있습니다'],
    '已經設定過管理帳號了': ['已经设置过管理账号了', 'An admin account has already been set up', '管理アカウントは設定済みです', '관리자 계정이 이미 설정되어 있습니다'],
    '密碼至少 4 個字': ['密码至少 4 个字符', 'Password must be at least 4 characters', 'パスワードは 4 文字以上にしてください', '비밀번호는 4자 이상이어야 합니다'],
    '密碼至少 6 個字': ['密码至少 6 个字符', 'Password must be at least 6 characters', 'パスワードは 6 文字以上にしてください', '비밀번호는 6자 이상이어야 합니다'],
    '新密碼至少 4 個字': ['新密码至少 4 个字符', 'New password must be at least 4 characters', '新しいパスワードは 4 文字以上にしてください', '새 비밀번호는 4자 이상이어야 합니다'],
    '新密碼至少 6 個字': ['新密码至少 6 个字符', 'New password must be at least 6 characters', '新しいパスワードは 6 文字以上にしてください', '새 비밀번호는 6자 이상이어야 합니다'],
    '密碼錯誤': ['密码错误', 'Incorrect password', 'パスワードが違います', '비밀번호가 틀렸습니다'],
    '帳號或密碼錯誤': ['账号或密码错误', 'Incorrect username or password', 'アカウントまたはパスワードが違います', '계정 또는 비밀번호가 틀렸습니다'],
    '密碼錯誤太多次，請 60 秒後再試': ['密码错误太多次，请 60 秒后再试', 'Too many wrong passwords — try again in 60 seconds', 'パスワードの誤りが多すぎます。60 秒後にもう一度お試しください', '비밀번호를 너무 많이 틀렸습니다. 60초 후에 다시 시도하세요'],
    '密碼由啟動設定 ADMIN_PASSWORD 固定，請改啟動檔': ['密码由启动设置 ADMIN_PASSWORD 固定，请修改启动文件', 'The password is fixed by ADMIN_PASSWORD at startup — change it in the launch script', 'パスワードは起動設定 ADMIN_PASSWORD で固定されています。起動ファイルを変更してください', '비밀번호는 시작 설정 ADMIN_PASSWORD로 고정되어 있습니다. 시작 파일을 수정하세요'],
    '目前密碼不正確': ['当前密码不正确', 'Current password is incorrect', '現在のパスワードが正しくありません', '현재 비밀번호가 올바르지 않습니다'],
    '使用 ADMIN_PASSWORD 時無法新增帳號': ['使用 ADMIN_PASSWORD 时无法添加账号', 'Accounts cannot be added while ADMIN_PASSWORD is used', 'ADMIN_PASSWORD 使用時はアカウントを追加できません', 'ADMIN_PASSWORD 사용 중에는 계정을 추가할 수 없습니다'],
    '帳號需 2–32 個字（英數字、中文、. _ - @）': ['账号需 2–32 个字符（英文数字、中文、. _ - @）', 'Username must be 2–32 characters (letters, digits, Chinese, . _ - @)', 'アカウント名は 2～32 文字（英数字・中国語・. _ - @）', '계정은 2~32자여야 합니다(영문·숫자·한자, . _ - @)'],
    '這個帳號已經存在': ['这个账号已经存在', 'This username already exists', 'このアカウントは既に存在します', '이미 존재하는 계정입니다'],
    '找不到這個帳號': ['找不到这个账号', 'Account not found', 'このアカウントが見つかりません', '계정을 찾을 수 없습니다'],
    '不能刪除自己目前登入的帳號': ['不能删除自己当前登录的账号', 'You cannot delete the account you are signed in with', '現在ログイン中のアカウントは削除できません', '현재 로그인한 계정은 삭제할 수 없습니다'],
    '至少要保留一個帳號': ['至少要保留一个账号', 'At least one account must remain', '少なくとも 1 つのアカウントが必要です', '계정을 최소 하나는 남겨야 합니다'],
    '不支援的格式（圖片：PNG/JPG/GIF/WebP，影片：MP4/WebM/MOV）': ['不支持的格式（图片：PNG/JPG/GIF/WebP，视频：MP4/WebM/MOV）', 'Unsupported format (images: PNG/JPG/GIF/WebP, videos: MP4/WebM/MOV)', '未対応の形式です（画像：PNG/JPG/GIF/WebP、動画：MP4/WebM/MOV）', '지원하지 않는 형식입니다(이미지: PNG/JPG/GIF/WebP, 동영상: MP4/WebM/MOV)'],
    '網址格式不正確': ['网址格式不正确', 'Invalid URL', 'URL の形式が正しくありません', 'URL 형식이 올바르지 않습니다'],
    '只支援 http / https 網址': ['只支持 http / https 网址', 'Only http / https URLs are supported', 'http / https の URL のみ対応しています', 'http / https URL만 지원합니다'],
    '這是一般網頁，但找不到可用的圖片。請改貼「圖片本身」的網址（在圖片上按右鍵 → 複製圖片網址）': ['这是一般网页，但找不到可用的图片。请改贴「图片本身」的网址（在图片上点右键 → 复制图片地址）', 'This is a regular web page with no usable image. Paste the URL of the image itself instead (right-click the image → Copy image address).', '通常の Web ページですが、使える画像が見つかりません。「画像そのもの」の URL を貼り付けてください（画像を右クリック → 画像アドレスをコピー）。', '일반 웹 페이지지만 사용할 수 있는 이미지를 찾지 못했습니다. 「이미지 자체」의 URL을 붙여 넣으세요(이미지에서 오른쪽 클릭 → 이미지 주소 복사).'],
    '連不到網頁上的圖片': ['连不到网页上的图片', 'Could not reach the image on that page', 'ページ上の画像に接続できません', '웹 페이지의 이미지에 연결할 수 없습니다'],
    '檔案太大（超過 500MB）': ['文件太大（超过 500MB）', 'File too large (over 500 MB)', 'ファイルが大きすぎます（500MB 超）', '파일이 너무 큽니다(500MB 초과)'],
    '不支援的簡報格式': ['不支持的演示文稿格式', 'Unsupported presentation format', '未対応のスライド形式です', '지원하지 않는 프레젠테이션 형식입니다'],
    '主機沒有安裝 LibreOffice，請先把簡報「另存 / 匯出成 PDF」再上傳': ['主机没有安装 LibreOffice，请先把演示文稿「另存 / 导出为 PDF」再上传', 'LibreOffice is not installed on the host — save / export the presentation as PDF first, then upload it', 'ホストに LibreOffice がインストールされていません。スライドを「PDF として保存 / 書き出し」してからアップロードしてください', '호스트에 LibreOffice가 설치되어 있지 않습니다. 프레젠테이션을 「PDF로 저장 / 내보내기」한 뒤 업로드하세요'],
  };

  // 含變動部分的字串：[正規式, { 語言: 範本 | (m, t) => 字串 }]
  // 範本中 $1…$9 = 原樣保留的擷取內容，$t1…$t9 = 擷取內容再翻譯一次
  const RULES = [
    [/^(目前連線中 · )?(區域網路|虛擬網卡 \/ VPN)（(.+)）$/, {
      'zh-CN': (m) => (m[1] ? '当前连接 · ' : '') + (m[2] === '區域網路' ? '局域网' : '虚拟网卡 / VPN') + `（${m[3]}）`,
      en: (m) => (m[1] ? 'Connected now · ' : '') + (m[2] === '區域網路' ? 'Local network' : 'Virtual adapter / VPN') + ` (${m[3]})`,
      ja: (m) => (m[1] ? '接続中 · ' : '') + (m[2] === '區域網路' ? 'ローカルネットワーク' : '仮想アダプター / VPN') + `（${m[3]}）`,
      ko: (m) => (m[1] ? '현재 연결 · ' : '') + (m[2] === '區域網路' ? '로컬 네트워크' : '가상 어댑터 / VPN') + ` (${m[3]})`,
    }],
    [/^已新增「(.+)」，預設密碼 a12345678，第一次登入時需變更$/, { 'zh-CN': '已新增「$1」，默认密码 a12345678，首次登录时需修改', en: 'Added "$1". Default password a12345678 — they must change it at first sign-in', ja: '「$1」を追加しました。初期パスワードは a12345678 で、初回ログイン時に変更が必要です', ko: '"$1" 추가됨. 기본 비밀번호 a12345678, 첫 로그인 때 변경해야 합니다' }],
    [/^已重設「(.+)」的密碼$/, { 'zh-CN': '已重置「$1」的密码', en: 'Reset the password for "$1"', ja: '「$1」のパスワードをリセットしました', ko: '"$1"의 비밀번호를 재설정했습니다' }],
    [/^把「(.+)」的密碼重設為預設密碼？\n對方下次登入時必須重新設定密碼。$/, { 'zh-CN': '把「$1」的密码重置为默认密码？\n对方下次登录时必须重新设置密码。', en: 'Reset the password for "$1" to the default?\nThey will have to set a new one at next sign-in.', ja: '「$1」のパスワードを初期パスワードにリセットしますか？\n次回ログイン時に新しいパスワードの設定が必要になります。', ko: '"$1"의 비밀번호를 기본값으로 재설정할까요?\n다음 로그인 때 새 비밀번호를 설정해야 합니다.' }],
    [/^帳號「(.+)」目前使用的是預設密碼。為了安全，設定自己的新密碼後才能開始使用。$/, { 'zh-CN': '账号「$1」目前使用的是默认密码。为了安全，设置自己的新密码后才能开始使用。', en: 'The account "$1" is still using the default password. For security, set your own password before continuing.', ja: 'アカウント「$1」は初期パスワードのままです。安全のため、新しいパスワードを設定してからご利用ください。', ko: '계정 "$1"은(는) 아직 기본 비밀번호를 사용 중입니다. 보안을 위해 새 비밀번호를 설정한 후 사용하세요.' }],
    [/^確定刪除帳號「(.+)」？$/, { 'zh-CN': '确定删除账号「$1」？', en: 'Delete the account "$1"?', ja: 'アカウント「$1」を削除しますか？', ko: '계정 "$1"을(를) 삭제할까요?' }],
    [/^已刪除「(.+)」$/, { 'zh-CN': '已删除「$1」', en: 'Deleted "$1"', ja: '「$1」を削除しました', ko: '"$1" 삭제됨' }],
    [/^已新增「(.+)」$/, { 'zh-CN': '已新增「$1」', en: 'Added "$1"', ja: '「$1」を追加しました', ko: '"$1" 추가됨' }],
    [/^#(\d+) (.+)$/, { 'zh-CN': '#$1 $t2', en: '#$1 $t2', ja: '#$1 $t2', ko: '#$1 $t2' }],
    [/^（播放中 (\d+) 頁(?:，自動補 (\d+) 頁純色)?）$/, {
      'zh-CN': (m) => `（播放中 ${m[1]} 页` + (m[2] ? `，自动补 ${m[2]} 页纯色）` : '）'),
      en: (m) => `(${m[1]} playing` + (m[2] ? `, ${m[2]} solid-color filler${m[2] === '1' ? '' : 's'} added)` : ')'),
      ja: (m) => `（再生中 ${m[1]} ページ` + (m[2] ? `、単色 ${m[2]} ページを自動補充）` : '）'),
      ko: (m) => `(재생 중 ${m[1]}페이지` + (m[2] ? `, 단색 ${m[2]}페이지 자동 추가)` : ')'),
    }],
    [/^(\d+) 台大屏等待配對$/, { 'zh-CN': '$1 台大屏等待配对', en: (m) => `${m[1]} screen${m[1] === '1' ? '' : 's'} waiting to pair`, ja: '$1 台の画面がペアリング待ち', ko: '화면 $1대가 페어링 대기 중' }],
    [/^已配對「([\s\S]+)」，大屏即將開始播放$/, { 'zh-CN': '已配对「$1」，大屏即将开始播放', en: 'Paired “$1”. Playback will start shortly.', ja: '「$1」をペアリングしました。まもなく再生が始まります', ko: '"$1" 페어링 완료. 곧 재생이 시작됩니다' }],
    [/^確定解除「([\s\S]+)」的配對？\n這台大屏會停止播放，並重新顯示配對碼。$/, { 'zh-CN': '确定解除「$1」的配对？\n这台大屏会停止播放，并重新显示配对码。', en: 'Unpair “$1”?\nThe screen will stop playing and show a new pairing code.', ja: '「$1」のペアリングを解除しますか？\nこの画面は再生を停止し、コードを再表示します。', ko: '"$1"의 페어링을 해제할까요?\n이 화면은 재생을 멈추고 페어링 코드를 다시 표시합니다.' }],
    [/^(儲存失敗|發佈失敗|上傳失敗|連不到主機|無法分享螢幕)：([\s\S]*)$/, { 'zh-CN': '$t1：$t2', en: '$t1: $t2', ja: '$t1：$t2', ko: '$t1: $t2' }],
    [/^([\s\S]+)：轉換第 (\d+)\/(\d+) 頁…$/, { 'zh-CN': '$1：转换第 $2/$3 页…', en: '$1: converting page $2/$3…', ja: '$1：$2/$3 ページを変換中…', ko: '$1: $2/$3페이지 변환 중…' }],
    [/^([\s\S]+)：簡報轉換中（可能需要一點時間）…$/, { 'zh-CN': '$1：演示文稿转换中（可能需要一点时间）…', en: '$1: converting presentation (this may take a while)…', ja: '$1：スライドを変換中（少し時間がかかる場合があります）…', ko: '$1: 프레젠테이션 변환 중(시간이 조금 걸릴 수 있습니다)…' }],
    [/^「([\s\S]+)」無法加入：([\s\S]*)$/, { 'zh-CN': '「$1」无法添加：$t2', en: 'Could not add “$1”: $t2', ja: '「$1」を追加できません：$t2', ko: '「$1」을(를) 추가할 수 없습니다: $t2' }],
    [/^上傳 (\d+)\/(\d+)：([\s\S]+)…$/, { 'zh-CN': '上传 $1/$2：$3…', en: 'Uploading $1/$2: $3…', ja: 'アップロード中 $1/$2：$3…', ko: '업로드 중 $1/$2: $3…' }],
    [/^已存成版型「([\s\S]+)」$/, { 'zh-CN': '已存为版式「$1」', en: 'Saved as layout “$1”', ja: 'レイアウト「$1」として保存しました', ko: '레이아웃 「$1」(으)로 저장했습니다' }],
    [/^刪除版型「([\s\S]+)」？（已使用的頁面不受影響）$/, { 'zh-CN': '删除版式「$1」？（已使用的页面不受影响）', en: 'Delete layout “$1”? (Pages already using it are not affected.)', ja: 'レイアウト「$1」を削除しますか？（使用中のページには影響しません）', ko: '레이아웃 「$1」을(를) 삭제할까요? (이미 사용 중인 페이지는 영향을 받지 않습니다)' }],
    [/^(\d+) 個元素 · 雙擊預覽也能開啟$/, { 'zh-CN': '$1 个元素 · 双击预览也能打开', en: (m) => `${m[1]} element${m[1] === '1' ? '' : 's'} · double-click the preview to open`, ja: '要素 $1 個 · プレビューをダブルクリックでも開けます', ko: '요소 $1개 · 미리보기를 더블클릭해도 열립니다' }],
    [/^第 (\d+) 張$/, { 'zh-CN': '第 $1 张', en: 'No. $1', ja: '$1 枚目', ko: '$1번째' }],
    [/^地點（目前：([\s\S]*)）$/, { 'zh-CN': '地点（当前：$t1）', en: 'Location (current: $t1)', ja: '場所（現在：$t1）', ko: '위치(현재: $t1)' }],
    [/^(Full HD 橫|4K 橫|Full HD 直|LED 長條) (\d+×\d+)$/, { 'zh-CN': '$t1 $2', en: '$t1 $2', ja: '$t1 $2', ko: '$t1 $2' }],
    [/^大屏會在畫面左上角起算 \((\d+), (\d+)\) 的位置，顯示 (\d+) × (\d+) 像素的輪播區。建議素材尺寸：(\d+) × (\d+)。$/, {
      'zh-CN': '大屏会在从画面左上角起算 ($1, $2) 的位置，显示 $3 × $4 像素的轮播区。建议素材尺寸：$5 × $6。',
      en: 'The screen shows a $3 × $4 px player area at ($1, $2) from the top-left corner. Recommended media size: $5 × $6.',
      ja: 'スクリーンの左上から ($1, $2) の位置に、$3 × $4 ピクセルの再生エリアを表示します。推奨素材サイズ：$5 × $6。',
      ko: '화면 왼쪽 위에서 ($1, $2) 위치에 $3 × $4 픽셀 재생 영역을 표시합니다. 권장 소재 크기: $5 × $6.',
    }],
    // 時鐘 / 日期格式選項：「格式名稱　範例」— 範例是使用者選的格式，原樣保留
    [/^([^　]+)　([\s\S]+)$/, { 'zh-CN': '$t1　$2', en: '$t1　$2', ja: '$t1　$2', ko: '$t1　$2' }, true],
    // server.js 的錯誤訊息
    [/^錯誤太多次，請 (\d+) 秒後再試$/, { 'zh-CN': '错误太多次，请 $1 秒后再试', en: 'Too many attempts — try again in $1 seconds', ja: '試行回数が多すぎます。$1 秒後にもう一度お試しください', ko: '시도 횟수가 너무 많습니다. $1초 후에 다시 시도하세요' }],
    [/^連不到這個網址：([\s\S]*)$/, { 'zh-CN': '连不到这个网址：$1', en: 'Could not reach this URL: $1', ja: 'この URL に接続できません：$1', ko: '이 URL에 연결할 수 없습니다: $1' }],
    [/^對方網站回應 (\d+)$/, { 'zh-CN': '对方网站返回 $1', en: 'The website responded with $1', ja: '相手サイトの応答：$1', ko: '상대 웹사이트 응답: $1' }],
    [/^網頁圖片回應 (\d+)$/, { 'zh-CN': '网页图片返回 $1', en: 'The page image responded with $1', ja: 'ページ画像の応答：$1', ko: '웹 페이지 이미지 응답: $1' }],
  ];
  // 第三個元素 true = 只有擷取內容真的有翻譯時才套用

  const CJK = /[㐀-鿿豈-﫿]/;
  const hasOwn = Object.prototype.hasOwnProperty;

  function norm(l) {
    if (!l) return null;
    l = String(l);
    if (CODES.includes(l)) return l;
    const s = l.toLowerCase();
    if (/^zh[-_](cn|sg|hans)/.test(s)) return 'zh-CN';
    if (s.startsWith('zh')) return 'zh-TW';
    if (s.startsWith('en')) return 'en';
    if (s.startsWith('ja')) return 'ja';
    if (s.startsWith('ko')) return 'ko';
    return null;
  }
  function detect() {
    let saved = null;
    try { saved = localStorage.getItem(LS_KEY); } catch {}
    if (norm(saved)) return norm(saved);
    const navs = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language]);
    for (const n of navs) { const c = norm(n); if (c) return c; }
    return 'zh-TW';
  }
  let lang = detect();

  // 翻譯「已去頭尾空白」的字串；找不到回傳 null
  function lookup(s, depth) {
    if (lang === 'zh-TW' || !s) return null;
    const col = COL[lang];
    if (hasOwn.call(D, s)) { const v = D[s][col]; return v == null ? null : v; }
    if (depth > 3 || !CJK.test(s)) return null;
    for (const [re, tpl, needSub] of RULES) {
      const m = re.exec(s);
      if (!m) continue;
      const fmt = tpl[lang];
      if (fmt == null) continue;
      let used = false;
      const sub = (k) => { const x = m[k] == null ? '' : m[k]; const r = lookup(x, depth + 1); if (r != null) used = true; return r == null ? x : r; };
      const out = typeof fmt === 'function' ? fmt(m, sub) : fmt.replace(/\$(t?)(\d)/g, (_, tt, k) => (tt ? sub(+k) : (m[+k] == null ? '' : m[+k])));
      if (needSub && !used) continue;
      return out;
    }
    return null;
  }
  // 公開的 t()：保留前後空白
  function t(s) {
    if (s == null || lang === 'zh-TW') return s;
    const str = String(s);
    const mm = /^(\s*)([\s\S]*?)(\s*)$/.exec(str);
    const r = lookup(mm[2], 0);
    return r == null ? str : mm[1] + r + mm[3];
  }

  // ---------- DOM 翻譯 ----------
  const ATTRS = ['placeholder', 'title', 'data-tip', 'aria-label'];
  const SKIP = '[contenteditable]:not([contenteditable="false"]), .stage, .slide, .tpl-row > span, [data-no-i18n], script, style, code, pre';
  const UIDOPT = /^[a-z0-9]{12,}$/; // 版型 <option value=uid>：使用者命名，不翻
  const textRec = new WeakMap(); // 文字節點 → { src, out }
  const attrRec = new WeakMap(); // 元素 → { 屬性: { src, out } }

  function skipEl(el) {
    if (el.matches(SKIP) || el.isContentEditable) return true;
    if (el.tagName === 'OPTION' && UIDOPT.test(el.value)) return true;
    return false;
  }
  function skipped(el) {
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) if (skipEl(n)) return true;
    return false;
  }
  function doText(node) {
    if (node.parentElement && node.parentElement.tagName === 'TEXTAREA') return; // textarea 的值是使用者內容
    const rec = textRec.get(node);
    const src = rec && node.data === rec.out ? rec.src : node.data;
    if (!CJK.test(src)) { if (rec) textRec.delete(node); return; }
    const out = t(src);
    if (out !== node.data) node.data = out;
    textRec.set(node, { src, out });
  }
  function doAttr(el, a) {
    const v = el.getAttribute(a);
    let recs = attrRec.get(el);
    if (v == null) { if (recs) delete recs[a]; return; }
    const rec = recs && recs[a];
    const src = rec && v === rec.out ? rec.src : v;
    if (!CJK.test(src)) { if (rec) delete recs[a]; return; }
    const out = t(src);
    if (out !== v) el.setAttribute(a, out);
    if (!recs) attrRec.set(el, (recs = {}));
    recs[a] = { src, out };
  }
  function doAttrs(el) { for (const a of ATTRS) if (el.hasAttribute(a)) doAttr(el, a); }

  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { if (root.parentElement && !skipped(root.parentElement)) doText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 11) return;
    if (root.nodeType === 1) { if (skipped(root)) return; doAttrs(root); }
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.nodeType === 1 && skipEl(n) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    for (let n = tw.nextNode(); n; n = tw.nextNode()) n.nodeType === 3 ? doText(n) : doAttrs(n);
  }

  let obs = null, origTitle = null;
  function applyAll() {
    document.documentElement.lang = HTML_LANG[lang];
    if (origTitle == null) origTitle = document.title;
    document.title = t(origTitle);
    if (document.body) walk(document.body);
    if (obs) obs.takeRecords(); // 整頁都處理過了，丟掉自己造成的變動紀錄
    mountPickers();
    syncPickers();
  }
  function onMutations(list) {
    for (const r of list) {
      if (r.type === 'childList') r.addedNodes.forEach(walk);
      else if (r.type === 'characterData') { const p = r.target.parentElement; if (p && !skipped(p)) doText(r.target); }
      else if (r.type === 'attributes') { if (r.target.isConnected && !skipped(r.target)) doAttr(r.target, r.attributeName); }
    }
    mountPickers();
    obs.takeRecords(); // 丟掉剛剛自己改字造成的紀錄，避免無限迴圈
  }

  // ---------- 語言選單 ----------
  const pickers = new Set();
  function picker() {
    const sel = document.createElement('select');
    sel.className = 'i18n-pick';
    sel.setAttribute('aria-label', 'Language / 語言');
    for (const [v, n] of LANGS) { const o = document.createElement('option'); o.value = v; o.textContent = n; sel.appendChild(o); }
    sel.value = lang;
    sel.addEventListener('change', () => setLang(sel.value));
    const wrap = document.createElement('label');
    wrap.className = 'i18n-pickwrap';
    wrap.setAttribute('data-no-i18n', '');
    const ic = document.createElement('i');
    ic.className = 'fa-solid fa-language';
    ic.setAttribute('aria-hidden', 'true');
    wrap.append(ic, sel);
    pickers.add(sel);
    return wrap;
  }
  function syncPickers() { for (const s of pickers) { if (!s.isConnected) pickers.delete(s); else if (s.value !== lang) s.value = lang; } }
  function mountPickers() {
    if (!document.body) return;
    const st = document.querySelector('.bar > #status');
    if (st && !(st.previousElementSibling && st.previousElementSibling.classList.contains('i18n-pickwrap'))) st.before(picker());
    const lc = document.querySelector('#login .lcard');
    if (lc && !lc.querySelector('.i18n-pickwrap')) lc.appendChild(picker());
  }
  function injectCSS() {
    if (document.getElementById('i18n-css')) return;
    const st = document.createElement('style');
    st.id = 'i18n-css';
    st.textContent = '.i18n-pickwrap{display:inline-flex;align-items:center;gap:6px;font-size:13px;color:inherit;cursor:pointer}'
      + '.i18n-pickwrap select{font:inherit;font-size:13px;padding:3px 6px;border-radius:7px;width:auto;min-width:0}'
      + '.bar .i18n-pickwrap{color:var(--bar-muted,#9aa3b5)}'
      + '.bar .i18n-pickwrap select{background:rgba(255,255,255,.06);color:var(--bar-ink,#e9ecf2);border:1px solid rgba(255,255,255,.18)}'
      + '.bar .i18n-pickwrap select option{color:#151923;background:#fff}'
      + '.lcard .i18n-pickwrap{justify-content:center;color:var(--muted,#687083)}';
    (document.head || document.documentElement).appendChild(st);
  }

  // ---------- alert / confirm / prompt ----------
  const _alert = window.alert, _confirm = window.confirm, _prompt = window.prompt;
  window.alert = function (m) { return arguments.length ? _alert.call(window, t(m)) : _alert.call(window); };
  window.confirm = function (m) { return arguments.length ? _confirm.call(window, t(m)) : _confirm.call(window); };
  window.prompt = function (m, d) { return arguments.length > 1 ? _prompt.call(window, t(m), d) : arguments.length ? _prompt.call(window, t(m)) : _prompt.call(window); };

  // ---------- 公開 API ----------
  // setLang(lang, persist = true)：persist=false 時不寫入 localStorage（大屏用）
  function setLang(l, persist = true) {
    const c = norm(l) || 'zh-TW';
    if (persist) { try { localStorage.setItem(LS_KEY, c); } catch {} }
    if (c === lang && started) { syncPickers(); return; }
    lang = c;
    if (started) applyAll();
    else document.documentElement.lang = HTML_LANG[lang];
  }

  let started = false;
  function start() {
    if (started) return;
    started = true;
    injectCSS();
    applyAll();
    obs = new MutationObserver(onMutations);
    obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  document.documentElement.lang = HTML_LANG[lang];
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  // 頁面換標題時呼叫：記下新的繁中原文再翻譯
  const setTitle = (zh) => { origTitle = zh; document.title = t(zh); };
  window.I18N = { t, setLang, setTitle, get lang() { return lang; }, LANGS: LANGS.map((x) => x.slice()), translatePage: () => started && applyAll() };
})();
