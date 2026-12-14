# SUN KNIGHT · 태양의 기사

**일식의 성당**　|　[**원작 플레이**](https://freeboxwork.github.io/sun-knight/)　·　[**예고편 50초**](https://freeboxwork.github.io/sun-knight/trailer/)　·　[보스 결투](https://freeboxwork.github.io/sun-knight/#duel)　·　[군단 도감](https://freeboxwork.github.io/sun-knight/#roster)

[![태양의 기사와 일식의 기사. 클릭하면 50초 예고편이 열립니다.](preview/Sun-Knight-Poster.jpg)](https://freeboxwork.github.io/sun-knight/trailer/)

성당의 마지막 종이 울렸다. 태양의 기사로 깨어나 해골 군단을 돌파하고, 제단 앞에서 빛을 삼킨 기사와 결투하세요.

**SUN KNIGHT**는 하나의 고딕 성당에서 도입부부터 엔딩까지 진행하는 싱글 플레이 3D 액션 게임입니다. WebGL 2를 지원하는 브라우저에서 실행됩니다. PC에서는 마우스와 키보드, 터치 화면에서는 가상 스틱과 여섯 개의 기술 버튼을 사용합니다. 첫 접속 시 약 59 MB의 게임 데이터를 받습니다. 그래픽 가속을 켠 Chrome 또는 Edge를 권장합니다.

## 이 포크에서 추가된 모드

원작 캠페인과 보스 결투는 그대로 두고, 메인 화면에 아래 두 모드를 추가했습니다. 위 플레이 링크는 원작이며 아래 변경은 포함하지 않습니다. 포크는 저장소에서 내려받아 [로컬 빌드](#로컬-빌드와-검증)로 실행할 수 있습니다.

| 모드 | 내용 |
| --- | --- |
| **일식의 시련** | **화살의 회랑**(궁수 둘과 보병) → **엇갈린 방진**(중갑병·기사·보병·군주) → **일식의 기사**(2단계 결투). 패배하면 처음부터 다시 도전합니다. |
| **반격 훈련** | 원작의 9개 패턴을 그대로 연습합니다. 피격한 범위와 피하는 방법, 금빛 반격 기회가 끝나기까지 남은 시간을 표시합니다. 도움말은 전투 화면에서 끌 수 있습니다. |

- **시련 메달:** 3라운드 돌파, 피격 0회, 전투 시간 1분 30초 이내를 각각 기록합니다. 라운드 전환과 일시정지 시간은 전투 시간에 포함하지 않습니다. 최고 시간과 무피격 최고 시간은 같은 브라우저에 저장됩니다.
- **훈련 목표:** 후속타까지 피해 없이 넘긴 뒤, 금빛 반격 기회 안에 적중시키면 1회 성공입니다. 연속 3회를 목표로 하며, 피격되거나 기회를 놓치면 연속 성공 횟수가 초기화됩니다. 화면의 화살표 또는 `[` / `]`로 패턴을 바꿀 수 있습니다.
- 이 포크는 원작의 성당·전투 리소스를 그대로 사용하며 새 모델·음원은 추가하지 않았습니다. 원작의 [자료와 출처](#자료와-출처) 표기를 보존했고, 에셋의 개별 재배포 조건은 원 출처를 확인해야 합니다.

## 실제 플레이 화면

| 일식의 시련 · 데스크톱 | 반격 훈련 · 390px 터치 화면 |
| :---: | :---: |
| <img src="preview/1-Eclipse-Trial-Round.jpg" width="560" alt="화살의 회랑 첫 전투와 시련 HUD"> | <img src="preview/2-Counter-Practice-Mobile.jpg" width="224" alt="반월 훈련, 도움말과 터치 조작"> |
| 두 궁수와 보병이 나오는 1라운드. 아래에 전투 시간과 피격 횟수가 표시됩니다. | 반월 훈련의 도움말, 연속 반격 횟수, 패턴 탐색 버튼을 한 화면에서 봅니다. |

## 구현된 시스템 상세

### 일식의 시련

- **화살의 회랑:** 좌우 궁수와 중앙 보병을 상대합니다. 원거리 사격을 피하며 가까운 적부터 잡거나, 한쪽 궁수를 먼저 압박할 수 있습니다.
- **엇갈린 방진:** 중갑병·기사·보병·군주가 이어서 나옵니다. 첫 라운드 종료 때 체력을 최대 32 회복합니다. 마지막 라운드로 넘어갈 때도 체력을 최대 32 회복하고, 성수 한 병을 최대 두 병까지 보충합니다. 보스전 전환 시 빛은 65입니다.
- **일식의 기사:** 원작의 두 단계 보스전과 바닥 예고를 그대로 씁니다. 보스가 쓰러지면 원작 엔딩 대신 시련 결과 화면으로 갑니다. 패배하면 방금 라운드가 아니라 첫 라운드부터 재도전합니다.
- **메달:** 돌파 메달은 완주, 무피격 메달은 피격 0회, 속도 메달은 전투 시간 90초 이하입니다. 전투가 진행될 때만 시간이 쌓이므로 라운드 전환과 일시정지는 제외됩니다. 최고 완주 기록과 최고 무피격 기록은 별도로 비교해 저장합니다.

### 반격 훈련

- 1단계 4종, 2단계 5종의 예고를 고정 반복합니다. 전투 화면의 좌우 화살표나 `[` / `]`로 바꿉니다. 훈련 중에는 양쪽 체력이 최소 1 아래로 내려가지 않으므로 한 패턴을 여러 번 연습할 수 있습니다.
- 후속 공격까지 통과하면 금빛 반격 창이 열립니다. 무피격 상태로 창 안에서 적중시키면 연속 기록이 늘고, 피격되거나 창이 끝날 때까지 한 번도 적중시키지 못하면 연속 기록이 0으로 돌아갑니다. 연속 3회가 목표입니다.
- 발밑에 찍힌 낙성, 직선 균열, 보스 뒤로 이어지는 반월 등 맞은 공격의 종류에 따라 벗어나는 법을 안내합니다. 도움말을 끄면 원인 문구와 반격 창 초 표시는 숨지만 연속 횟수와 판정은 그대로입니다.

## 기술 상세

| 코드 | 역할 |
| --- | --- |
| [`src/battle.js`](src/battle.js) | 원작의 고정 전투 틱을 공유하며 시련의 별도 적 편성과 모드 전환을 처리합니다. 반격 훈련은 기존 보스 회복 상태와 명중 판정을 사용해 마지막 후속타 이후의 반격만 계산합니다. |
| [`src/play.js`](src/play.js), [`src/game.css`](src/game.css) | 시련 메뉴·HUD·결과와 반격 상태·힌트·터치 버튼을 DOM에 표시합니다. UI의 남은 시간은 0.1초 단위로 올림 표시하며 실제 판정은 전투 로직에서 합니다. |
| `localStorage` | `sun-knight.eclipse-trial.v1` 키로 두 기록을 정수 밀리초 단위에 저장합니다. 기기나 브라우저 간 동기화는 없으며, 브라우저가 저장을 막아도 게임은 계속되고 결과 화면에 저장 실패가 표시됩니다. |
| [`tools/build.mjs`](tools/build.mjs), [`tools/pages.mjs`](tools/pages.mjs) | Three.js/WebGL 2와 GLSL을 사용하는 같은 게임을 독립 HTML과 정적 사이트로 빌드합니다. 정적 빌드는 JS와 모델·이미지·음원을 내용 해시가 붙은 파일로 나눕니다. 시련과 반격 훈련에는 새 모델이나 음원 의존성이 없습니다. |
| [`tools/battle.test.mjs`](tools/battle.test.mjs), [`tools/verify-fork.mjs`](tools/verify-fork.mjs) | 규칙 테스트에서 정상 입력으로 3라운드 완주, 최고 기록과 저장 실패, 반격 성공·실패를 검사합니다. Chromium 검사는 메뉴, 첫 라운드 HUD와 일시정지, 모바일 힌트와 패턴 전환을 확인합니다. |

## 게임플레이 예고편

[![보스의 공격 예고, 방벽과 반격이 이어지는 실제 게임플레이 발췌](preview/web/duel.webp)](https://freeboxwork.github.io/sun-knight/trailer/)

이미지를 누르면 **Remotion으로 제작한 본편**이 열립니다. 7초부터 해골 군단, 25초부터 보스의 등장, 30초부터 공격 예고와 회피가 이어집니다. 상영 화면의 **게임 시작**으로 같은 성당에 입장할 수 있습니다.

| 영상 | 상영 | MP4 파일 |
| --- | --- | --- |
| 본편 · 50초 · 60 fps | [가로 화면](https://freeboxwork.github.io/sun-knight/trailer/) | [1080p](https://freeboxwork.github.io/sun-knight/trailer/Sun-Knight-Trailer.mp4) · [720p](https://freeboxwork.github.io/sun-knight/trailer/share/Sun-Knight-Trailer-720p.mp4) |
| 숏폼 · 15초 · 60 fps | [세로 화면](https://freeboxwork.github.io/sun-knight/trailer/#short) | [1080p](https://freeboxwork.github.io/sun-knight/trailer/Sun-Knight-Short.mp4) · [720p](https://freeboxwork.github.io/sun-knight/trailer/share/Sun-Knight-Short-720p.mp4) |

## 전투

[**성당 진입**](https://freeboxwork.github.io/sun-knight/#play)에서는 두 차례의 군단전과 보스전이 이어집니다. **잿빛 전당**에서 보병 두 명과 궁수를 상대하고 나면 체력을 최대 32 회복합니다. **왕의 근위대**에서는 중갑병, 기사, 군주, 궁수가 함께 나옵니다. **일식의 기사**가 나타나면 체력 140, 빛 65, 성수 두 병으로 결투를 시작합니다. 보스에게 쓰러져도 같은 조건으로 결투부터 재도전할 수 있습니다. 새로고침하면 전투 진행이 초기화됩니다.

| 조작 | 동작 |
| --- | --- |
| WASD 또는 방향키 · Shift | 화면 기준으로 달리기 · 누르는 동안 걷기 |
| 왼쪽 드래그 · 휠 · R | 시점 회전 · 거리 조절 · 기본 구도 복귀 |
| 왼쪽 클릭 · J · 1 | 가까운 적에게 연격. 길게 누르면 3타까지 이어집니다. |
| 2 | **화염참**으로 거리를 좁히며 전방을 공격합니다. |
| 3 | **빛의 방벽**을 펼칩니다. 약 0.42초 안에 공격을 받으면 반격하며 빛을 18 얻습니다. |
| 4 · Space | 이동 방향으로 회피합니다. 방향을 놓으면 적에게서 멀어집니다. |
| Q · K · 오른쪽 클릭 | 빛 60을 소모해 **태양파**로 주변을 공격합니다. |
| E | **성수** 한 병으로 체력을 56 회복합니다. |
| Enter · Esc/P · F · M | 컷씬 건너뛰기 · 일시정지 · 전체 화면 · 음소거 |

[![보스가 반월을 준비하는 순간. 바닥에 공격 방향과 범위가 나타납니다.](preview/Sun-Knight-Duel.jpg)](https://freeboxwork.github.io/sun-knight/#practice)

### 일식의 기사를 상대하는 법

먼저 바닥을 읽으세요. **반월**은 부채꼴 옆, **황혼의 균열**은 직선 옆이 안전합니다. **낙성**은 발밑의 원이 자리를 잡은 다음 빠져나옵니다. **검은 태양**은 고리 안으로, **개기일식**은 원 밖으로 움직여야 합니다. 2단계에서는 보랏빛 점선이 후속타를 예고합니다.

공격이 끝나고 금빛 **반격 기회**가 뜨면 보스가 받는 피해 배율이 0.41에서 1.65로 바뀝니다. 이때를 위해 빛을 모아 두세요. [보스 패턴 연습](https://freeboxwork.github.io/sun-knight/#practice)에서 대괄호 키나 화면 화살표로 1단계 네 종류와 2단계 다섯 종류를 하나씩 반복할 수 있습니다. [타격 연습](https://freeboxwork.github.io/sun-knight/#impact)에서는 보병과 기사의 피격, 중갑병이 방어하는 소리를 비교할 수 있습니다.

## ASTRA 6.3이 맡은 작업

이 프로젝트는 사용자가 제시한 성당 전투 콘셉트에서 출발했습니다. 사용자는 주인공의 투구와 크기, 손의 자세, 전신 동작의 무게감, 카메라 거리와 조작을 검토하고 여러 시안에서 최종 방향을 선택했습니다. **ASTRA 6.3은 그 피드백을 게임 코드, 에셋 가공 도구, 애니메이션, 영상 편집, 검증과 배포에 반영했습니다.** 아래 링크에서 실행 결과와 구현을 함께 볼 수 있습니다.

| 분야 | ASTRA 6.3이 구현한 내용 | 제작에 사용한 도구와 자료 |
| --- | --- | --- |
| [성당을 둘러보기](https://freeboxwork.github.io/sun-knight/#cathedral) | 기둥, 아치, 천장, 창, 계단과 제단을 3D로 구성하고 촛불과 바닥 반사, 창을 통과하는 색광을 구현했습니다. | Three.js, WebGL 2, GLSL, ImageGen 장식 이미지, Poly Haven 석재 |
| [플레이어와 군단](https://freeboxwork.github.io/sun-knight/#roster) | 캐릭터 시안과 생성 조건을 정리하고, 3D 원본의 크기와 방향을 맞춰 근접 감상용과 전투용으로 가공했습니다. 원래 손에 관절과 가중치를 추가하고 눈과 망토의 동작을 연결했습니다. | ImageGen, Tripo Studio HD 3.5, glTF Transform, meshoptimizer |
| [기술과 발 디딤](https://freeboxwork.github.io/sun-knight/#hero-motion) | 주인공 체형에 보행과 연격을 맞추고 공격별로 발, 골반, 가슴, 팔의 시간차를 조정했습니다. 적의 공격과 공통 피격, 손과 장비의 접촉도 처리했습니다. | Mixamo, Google Flow, RGB MoCap의 GEM-X, 자바스크립트 키프레임과 역운동학 |
| [캠페인](docs/campaign.md) | 이동, 적의 접근과 공격, 범위 판정, 기술 자원, 보스 2단계, 승패와 재도전, 컷씬 및 연습 모드를 구현했습니다. | 고정 시간 간격의 전투 시뮬레이션, 실시간 게임 카메라 |
| [타격 연출](docs/impact.md) | 접촉 순간의 정지, 상대의 반동과 넘어짐, 파편, 잔광, 화면 반응과 타격음을 하나의 명중 기록으로 동기화했습니다. | Three.js, GLSL, Web Audio API |
| [화면과 소리](docs/soundtrack.md) | 문장과 아이콘을 HUD에 배치하고 체력, 빛, 재사용 시간, 성수 수량, 미니맵을 전투 상태에 연결했습니다. 네 곡을 선별해 장면별 반복과 전환을 설계하고 효과음을 합성했습니다. | ImageGen UI 이미지, DOM/CSS, Gemini 생성 음악, Web Audio |
| [예고편 제작](trailer/README.md) | 게임을 일정한 입력으로 재생해 프레임 단위로 촬영하고, 두 화면비에 맞춰 편집했습니다. 제목, 대사, 일식 효과 및 스테레오 믹스를 구성했습니다. | Playwright, React, TypeScript, Remotion, Python, FFmpeg |
| [테스트와 배포](.github/workflows/pages.yml) | 전투, 리깅, 브라우저 입력을 검사하고 독립 실행 HTML과 GitHub Pages용 파일을 만드는 빌드를 구성했습니다. | Node.js, esbuild, sharp, GitHub Actions와 Pages |

실행 중에는 AI 서비스나 계정 로그인이 필요 없습니다. 캐릭터의 초기 메시와 PBR 텍스처는 Tripo가 생성했고, 일부 동작과 배경 음악에는 위에 적은 외부 도구의 결과를 사용했습니다. 아래에는 게임 안에서 직접 계산하는 부분을 더 자세히 정리했습니다.

### 빛이 닿는 성당

[건축 코드](src/architecture.js)와 [제단 코드](src/chancel.js)는 반복되는 부재를 [공유 기하 구조](src/geometry.js)로 배치합니다. [재질 셰이더](src/glsl/world.frag)는 돌의 법선과 거칠기, 젖은 바닥과 금속 상감을 구분합니다. 바닥에 비치는 창과 제단은 수평면에 대칭으로 놓은 두 번째 카메라로 그립니다.

[조명](src/glsl/light.glsl)과 [대기 셰이더](src/glsl/atmosphere.frag)는 같은 창문 패턴을 참조합니다. 카메라에서 표면까지 여러 점을 따라가며 그림자와 빛의 산란을 계산합니다. 간접광은 주변 픽셀의 깊이와 색을 모아 한 번 반사되는 빛을 근사하므로 화면 밖 물체의 색은 반영되지 않습니다. [렌더러](src/renderer.js)가 이를 HDR 장면과 합치고 [최종 합성](src/glsl/composite.frag)에서 번짐과 명암을 조정합니다.

### 캐릭터가 움직이기까지

[![해골 보병, 중갑병, 군주, 기사와 궁수](preview/Legion.jpg)](https://freeboxwork.github.io/sun-knight/#roster)

- **경량화**　[모델 처리 도구](tools/vesper.mjs)가 태양 기사의 몸체를 237,620개 삼각형에서 근접용 82,000개, 전투용 26,800개로 줄입니다. [캐릭터 렌더러](src/vesper.js)는 두 버전에서 정점과 재질을 공유하고 화면에 보이는 크기에 따라 삼각형 인덱스를 바꿉니다.
- **손 리깅**　보스는 [오른손](https://freeboxwork.github.io/sun-knight/#boss-grip)과 [왼손](https://freeboxwork.github.io/sun-knight/#boss-left)을 따로 볼 수 있습니다. 기존 메시 위에 손가락마다 관절 세 개를 놓고, 팔의 축 회전을 팔뚝의 보조 관절에 분산했습니다. [리깅 과정](docs/hand-rigging.md)과 [회귀 검사](tools/hands.test.mjs)에 기준을 남겼습니다.
- **보행과 공격**　[걷기](https://freeboxwork.github.io/sun-knight/#hero-walk)와 [달리기](https://freeboxwork.github.io/sun-knight/#hero-run)는 [플레이어 전용 리타기팅](docs/mixamo.md)을 거칩니다. 해골 보병은 맨손으로 몸을 낮춰 내딛습니다. 근접 네 병종은 [각기 다른 전신 동작](tools/legion-attack.mjs)을 쓰고, [공통 피격](tools/legion-mocap.mjs)은 체격에 따라 반응 크기를 달리합니다.
- **궁수 비교**　[3D 비교 화면](https://freeboxwork.github.io/sun-knight/preview/Archer-Compare.html)에서 직접 만든 동작 A와 77개 관절의 움직임을 반영한 B를 전환할 수 있습니다. 게임에는 B를 적용했습니다. [제작 기록](docs/rgb-mocap.md)과 [비교 결과](docs/archer-mocap.md)에 측정 방식과 한계를 적었습니다.

### 타격과 카메라

[전투 로직](src/battle.js)은 1/120초씩 진행됩니다. 보스의 바닥 예고와 실제 판정이 같은 위치, 방향, 시간을 읽습니다. [연격 시간 곡선](src/rhythm.js)은 각 타를 시작한 지 238ms, 252ms, 350ms에 접촉 자세를 통과합니다. [명중 기록](src/impact.js)을 바탕으로 피격 반응, 파편, 효과음이 함께 시작됩니다. 빗나간 공격에는 정지 효과가 없습니다.

[전투 카메라](src/combat-camera.js)는 보스가 돌아서도 사용자가 선택한 각도를 유지합니다. [입력 처리](src/play.js)는 왼쪽 클릭과 길게 누르기, 시점 드래그를 구분합니다. 이동과 [미니맵](src/hotbar.js)은 화면 기준이며 회피를 시작한 뒤 카메라를 돌려도 이미 정한 회피 방향은 유지합니다.

### 컷씬, 음악과 영상

도입부, 보스 등장과 엔딩은 브라우저가 실제 성당과 캐릭터를 그리며 진행합니다. [음악 재생기](src/music.js)가 장면에 맞는 곡을 골라 반복 지점의 앞뒤 파형을 0.64초 동안 섞습니다. [90초 음악 모음](preview/Sun-Knight-OST.mp3)에서 전환을 들을 수 있습니다.

예고편은 [입력 기록](tools/campaign-input.mjs)을 [촬영 도구](trailer/tools/record.mjs)에서 재생해 만들었습니다. [Remotion 타임라인](trailer/src/Film.tsx)에 장면을 배치하고 [활자](trailer/src/Inscription.tsx), [광학 효과](trailer/src/Optics.tsx), [일식 셰이더](trailer/tools/corona.frag), [음향 믹스](trailer/tools/mix.py)를 합쳤습니다. 세로판은 세로 화면으로 다시 촬영했습니다. 공개 저장소에는 편집 코드와 완성된 MP4를 담았고, 중간 촬영본과 오디오 스템은 [재촬영 절차](trailer/README.md)로 생성할 수 있습니다.

## 로컬 빌드와 검증

Node.js 24와 npm을 사용합니다. 아래 명령은 프로젝트 루트에서 실행하세요.

```sh
git clone --branch eclipse-trial https://github.com/sigco3111/sun-knight.git
cd sun-knight
npm ci
npm run build
npm start
```

[로컬 게임](http://127.0.0.1:4173/)으로 접속하거나 빌드된 `index.html`을 직접 여세요. 이 HTML 한 파일로 오프라인 플레이가 가능합니다. 모델을 처음 가공하는 빌드는 시간이 걸립니다.

| 명령 | 확인할 내용 |
| --- | --- |
| `npm run test:logic` | 원작 전투와 카메라·리깅 검사, 시련 3라운드 완주 및 기록 조건, 반격 훈련 성공 조건 |
| `npm test` | 위 테스트에 이어 설치된 Chrome에서 실제 캠페인, 음향, 터치 입력, WebGL 2 미지원 안내 검사 |
| `node tools/verify-fork.mjs` | 포크 전용 데스크톱 메뉴·시련 첫 라운드·일시정지 및 390px 터치 반격 훈련 검사 |
| `npm run pages` | 오프라인 HTML과 서버용 `dist/` 생성. 게임 자산은 바이너리로 나누고 예고편은 별도의 상영 화면에서 불러옵니다. |
| `node tools/verify-pages.mjs` | 공개 주소에서 게임 로딩, 두 영상의 재생, 전투와 연습 모드 진입 확인 |

- **이번 포크에서 확인:** 깨끗한 체크아웃에서 `npm ci`와 `npm run build` 후 로직 59개 통과. Chromium에서 데스크톱 시련 진입·일시정지와 390×844 터치 훈련 진입·피격 안내·힌트 전환·다음 패턴을 확인했습니다.
- **검증 범위:** 시련 3라운드 완주와 연속 반격 조건은 로직 테스트로 확인했습니다. 터치 실기기(iOS Safari 등)에서의 완주 및 성능은 확인하지 않았습니다. 한글이 네모로 보이는 데스크톱 환경에서는 운영체제에 한글 글꼴을 설치하세요.
- [배포 워크플로](.github/workflows/pages.yml)는 정적 `dist/`를 만들어 Pages에 올리는 GitHub Actions 구성입니다. 원작 링크에는 포크의 두 모드가 없습니다.

## 자료와 출처

- [성당](art/cathedral.png) · [장미창](art/glass.png) · [천문도](art/solar.png) · [태양 기사 원화](art/hero/concept.png) · [최종 보스 원화](art/boss/concept.png) · [HUD 제작 요청문](art/gui/prompts.txt)
- 석재는 Poly Haven의 [Cobblestone Floor 03](https://polyhaven.com/a/cobblestone_floor_03), [Stone Wall 02](https://polyhaven.com/a/stone_wall_02), [Rock Face 04](https://polyhaven.com/a/rock_face_04)를 사용했습니다.
- 캐릭터 제작에는 Tripo Studio, 모션에는 Adobe Mixamo와 [RGB MoCap](https://github.com/toyxyz/toyxyz_RGBMocap)을 사용했습니다. 원본 Mixamo FBX는 포함하지 않습니다. 배경 음악의 [생성 요청문](art/music/prompts.txt)과 [사용 구간](docs/soundtrack.md)을 함께 제공합니다.
- 예고편 글꼴은 [Cinzel](trailer/public/type/Cinzel-OFL.txt)과 [Noto Serif KR](trailer/public/type/Noto-Serif-KR-OFL.txt)입니다. Three.js와 meshoptimizer의 라이선스 고지는 게임 HTML 안에 포함됩니다.

**라이선스 범위:** 원작 저장소에는 프로젝트 전체에 적용되는 별도 라이선스가 표시되어 있지 않습니다. Poly Haven 석재 및 OFL 글꼴은 각 원 출처의 조건을 따릅니다. 캐릭터·무기와 별도 모션·음원의 표시나 공개 주소는 다른 게임에 전용하거나 에셋만 따로 재배포할 수 있다는 뜻이 아닙니다.
