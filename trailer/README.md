# SUN KNIGHT · 일식의 성당

[상영 화면](https://freeboxwork.github.io/sun-knight/trailer/) · [가로 50초](https://freeboxwork.github.io/sun-knight/trailer/Sun-Knight-Trailer.mp4) · [세로 15초](https://freeboxwork.github.io/sun-knight/trailer/Sun-Knight-Short.mp4) · [4K 포스터](../preview/Sun-Knight-Poster.jpg) · [세로 표지](../preview/Sun-Knight-Short.jpg)

[![태양의 기사와 일식의 기사](../preview/Sun-Knight-Poster.jpg)](https://freeboxwork.github.io/sun-knight/trailer/Sun-Knight-Trailer.mp4)

공개 상영 화면에서 본편과 세로판을 선택할 수 있습니다. 두 영상은 Remotion 원본에서 만든 웹용 파일입니다. **게임 시작**은 같은 탭에서 게임으로 돌아갑니다. 원본 편집 프로젝트는 이 폴더에 있습니다.

## 영상과 표지

| 파일 | 길이 | 사양 |
| --- | --- | --- |
| [본편](https://freeboxwork.github.io/sun-knight/trailer/Sun-Knight-Trailer.mp4) | 50초 | 1920 × 1080, 60 fps, 92.9 MB |
| [세로 숏폼](https://freeboxwork.github.io/sun-knight/trailer/Sun-Knight-Short.mp4) | 15초 | 1080 × 1920, 60 fps, 28.1 MB |
| [공유용 본편](../preview/share/Sun-Knight-Trailer-720p.mp4) | 50초 | 1280 × 720, 60 fps, 46.7 MB |
| [공유용 숏폼](../preview/share/Sun-Knight-Short-720p.mp4) | 15초 | 720 × 1280, 60 fps, 14.1 MB |
| [가로 포스터](../preview/Sun-Knight-Poster.jpg) | 표지 | 3840 × 2160 |
| [세로 포스터](../preview/Sun-Knight-Short.jpg) | 표지 | 1080 × 1920 |

영상은 모두 H.264, Rec.709, AAC 스테레오 48 kHz입니다. 실제 플레이 장면에는 체력바, 기술 아이콘, 피해량, 보스 공격 예고가 보입니다. 촬영 중에는 튜토리얼과 브라우저 도구 단추를 숨겼습니다. 세로판은 세로 화면에서 플레이를 다시 녹화하고 인물 구도와 음악을 별도로 잡았습니다.

웹용 인코딩 전 마스터의 본편 3,000프레임과 세로판 900프레임을 검사했습니다. 전투 8구간에서 원본과 대조한 결과 가장 잘 일치하는 프레임의 시간차는 모두 0이었습니다. 최종 영상에서 추출한 오디오와 편집 트랙의 시간차도 두 편 모두 0샘플이었습니다. 본편은 −14.05 LUFS, 세로판은 −14.11 LUFS로 측정됐습니다.

## 본편 편집

| 구간 | 장면 | 소리 |
| --- | --- | --- |
| 0.00–7.10초 | 태양 문장, 푸른 눈, 성당 입장 | 첫 빛의 기도 |
| 7.10–19.30초 | 군단, 화염참, 방벽, 태양파 | 철의 행렬과 전투음 |
| 19.30–24.87초 | 두 기사의 대화 | 종소리와 일식의 기사 |
| 24.87–30.10초 | 일식의 기사가 일어서다 | 검은 왕관의 왈츠 |
| 30.10–43.87초 | 반월 반격, 황혼의 균열, 개기일식과 낙성 | 합창과 전투음 |
| 43.87–50.00초 | 일식이 걷히고 제목이 보인다 | 마지막 합주와 잔향 |

이야기와 대사는 게임의 입장과 보스 등장 장면에서 가져왔습니다. 실제 결말은 보여주지 않습니다. 원곡 네 곡의 제작 과정은 [사운드트랙 문서](../docs/soundtrack.md)에 있습니다.

## 다시 편집하기

게임 폴더 아래 `trailer`에서 명령을 실행합니다. 공개 저장소에는 편집 코드와 그래픽, 글꼴, 웹용 완성본을 넣었습니다. 대용량 촬영 중간본과 오디오 스템은 아래 재촬영 절차로 생성합니다. 새로 복제했다면 프로젝트 루트에서 게임을 먼저 빌드하고 이 폴더에서 `npm.cmd ci`로 의존성을 먼저 설치합니다. 촬영본과 음향 트랙을 준비한 뒤 아래 편집 명령을 사용하세요.

```powershell
npm.cmd run dev
npm.cmd run lint
npm.cmd run export
npm.cmd run share
```

[가로 타임라인](http://localhost:3141/SunKnight) · [세로 타임라인](http://localhost:3141/EclipseShort) · [표지](http://localhost:3141/Poster)

- `npm.cmd run film`, `npm.cmd run short`, `npm.cmd run cover`는 선택한 결과물만 다시 만듭니다. 같은 이름의 출력 파일을 교체합니다.
- `npm.cmd run share`는 완성된 두 영상에서 FFmpeg로 공유용 MP4 두 편과 세로 표지를 만듭니다. 오디오 스트림은 그대로 복사합니다. FFmpeg 경로는 아래 촬영 안내와 같습니다.
- [Film.tsx](src/Film.tsx)에서 장면을 찾습니다. Studio에서 촬영 클립과 대사, 타이틀의 문구와 위치를 선택해 편집할 수 있습니다. 시간 단위는 60분의 1초입니다.
- [Inscription.tsx](src/Inscription.tsx)는 금속 활자와 대사, [Optics.tsx](src/Optics.tsx)는 광학 전환과 입자, [Cover.tsx](src/Cover.tsx)는 표지입니다. 낱개의 불씨와 빛 궤적은 코드로 계산합니다. 마지막 일식 배경은 [GLSL 셰이더](tools/corona.frag) 렌더링 결과를 클립으로 넣었습니다.
- 사운드는 음악, 게임 효과음, 디자인 효과음의 세 트랙입니다. 각 트랙은 편집에 맞춰 미리 믹스한 24비트 WAV입니다. 클립을 옮기면 [mix.py](tools/mix.py)의 `score()`에서 동기화할 시작 프레임을 함께 조정합니다. `game(시작, 원본시작, 길이, 게인)`의 처음 세 인자는 프레임입니다.
- 제목의 영문은 Cinzel, 한글은 Noto Serif KR입니다. 글꼴과 OFL 문서는 [public/type](public/type)에 있습니다. 포스터와 일식에는 게임의 갑옷, 문장과 바닥의 천문도 에셋을 사용했습니다.

## 원본부터 다시 촬영할 때

아래 명령은 **게임 프로젝트 루트**에서 실행합니다. 시작하기 전에 루트에서 <code>npm ci</code>, <code>npm run build</code>, <code>npm --prefix trailer ci</code>를 실행합니다. 이미 촬영한 클립을 편집할 때는 이 과정이 필요 없습니다. 촬영은 그래픽 가속을 지원하는 Chrome, 게임 빌드와 게임의 Node 의존성, FFmpeg 및 FFprobe를 사용합니다. 실행 파일이 PATH에 없으면 환경 변수 `FFMPEG`와 `FFPROBE`로 지정합니다. 오디오와 검사는 [requirements.txt](tools/requirements.txt)의 패키지를 사용합니다.

```powershell
node trailer/tools/record.mjs
node trailer/tools/record.mjs --portrait
node trailer/tools/script.mjs
node trailer/tools/selects.mjs
node trailer/tools/camera.mjs
node trailer/tools/camera.mjs --vertical first oath throne last eclipse
node trailer/tools/camera.mjs --poster portrait shadow
node trailer/tools/corona.mjs --probe
node trailer/tools/corona.mjs
python trailer/tools/mix.py
npm.cmd --prefix trailer run export
npm.cmd --prefix trailer run share
python trailer/tools/check.py
```

- [record.mjs](tools/record.mjs)는 로컬 빌드로 생성한 `index.html`을 실행합니다. [캠페인 입력](../tools/campaign-input.mjs)의 키 입력을 60 Hz로 재생합니다. 매 프레임에 실제 게임의 체력, 적 체력과 전투 단계를 비교합니다. Web Audio의 배경음만 꺼서 전투음을 별도로 녹음합니다.
- [camera.mjs](tools/camera.mjs)는 임시 폴더 `.checks/film`에 촬영용 빌드를 만듭니다. 촬영용 카메라와 초점은 [takes.mjs](tools/takes.mjs)에서 정합니다. `--probe`로 먼저 구도를 점검합니다. 촬영용 설정은 원본 게임에 기록되지 않습니다.
- [check.py](tools/check.py)는 모든 출력 프레임을 디코딩하고 화면 정지와 암전, 게임플레이 8개 구간의 원본 일치도, 최종 오디오의 시간차와 음량을 확인합니다. 소스나 러닝타임 변경 시 비교할 프레임도 새 편집에 맞게 조정합니다.
