import React from "react";
import { Audio, Video } from "@remotion/media";
import {
  AbsoluteFill,
  Interactive,
  Sequence,
  Track,
  interpolate,
  staticFile,
  useCurrentFrame,
} from "remotion";
import { Inscription, Lockup } from "./Inscription";
import { Dust, Lens, Prologue, Stroke, Transit } from "./Optics";

export const MainFilm: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: "#030409" }}>
      <Track name="촬영 원본 · 60 fps">
        <Video
          name="가슴의 태양"
          src={staticFile("film/oath.mp4")}
          from={0}
          durationInFrames={126}
          muted
        />
        <Video
          name="푸른 불꽃"
          src={staticFile("film/eclipse.mp4")}
          from={126}
          durationInFrames={88}
          trimBefore={49}
          muted
        />
        <Video
          name="성당의 천구"
          src={staticFile("film/zenith.mp4")}
          from={214}
          durationInFrames={53}
          trimBefore={26}
          muted
        />
        <Video
          name="붉은 망토"
          src={staticFile("film/pilgrim.mp4")}
          from={267}
          durationInFrames={159}
          trimBefore={25}
          muted
        />
        <Video
          name="왕의 근위대"
          src={staticFile("film/legion.mp4")}
          from={426}
          durationInFrames={78}
          trimBefore={51}
          muted
        />
        <Video
          name="화염참과 연격"
          src={staticFile("film/first.mp4")}
          from={504}
          durationInFrames={124}
          trimBefore={5}
          muted
        />
        <Video
          name="해골 궁수"
          src={staticFile("film/archer.mp4")}
          from={628}
          durationInFrames={70}
          trimBefore={35}
          muted
        />
        <Video
          name="플레이 01 · 잿빛 전당"
          src={staticFile("film/counter.mp4")}
          from={698}
          durationInFrames={152}
          trimBefore={27}
          muted
        />
        <Video
          name="태양파"
          src={staticFile("film/wave.mp4")}
          from={850}
          durationInFrames={40}
          trimBefore={37}
          muted
        />
        <Video
          name="플레이 02 · 왕의 근위대"
          src={staticFile("film/guard.mp4")}
          from={890}
          durationInFrames={216}
          trimBefore={12}
          muted
        />
        <Video
          name="반격"
          src={staticFile("film/shield.mp4")}
          from={1106}
          durationInFrames={52}
          trimBefore={10}
          muted
        />
        <Video
          name="서약"
          src={staticFile("film/portrait.mp4")}
          from={1158}
          durationInFrames={166}
          muted
        />
        <Video
          name="그림자"
          src={staticFile("film/shadow.mp4")}
          from={1324}
          durationInFrames={168}
          muted
        />
        <Video
          name="일식의 기사"
          src={staticFile("film/awaken.mp4")}
          from={1492}
          durationInFrames={128}
          trimBefore={1}
          muted
        />
        <Video
          name="대치"
          src={staticFile("film/throne.mp4")}
          from={1620}
          durationInFrames={186}
          trimBefore={4}
          muted
        />
        <Video
          name="플레이 03 · 반월과 반격"
          src={staticFile("film/crescent.mp4")}
          from={1806}
          durationInFrames={198}
          trimBefore={48}
          muted
        />
        <Video
          name="플레이 04 · 황혼의 균열"
          src={staticFile("film/fissure.mp4")}
          from={2004}
          durationInFrames={168}
          trimBefore={27}
          muted
        />
        <Video
          name="플레이 05 · 개기일식"
          src={staticFile("film/blackout.mp4")}
          from={2172}
          durationInFrames={96}
          trimBefore={22}
          muted
        />
        <Video
          name="일식의 중심"
          src={staticFile("film/fall.mp4")}
          from={2268}
          durationInFrames={74}
          trimBefore={32}
          muted
        />
        <Video
          name="플레이 06 · 낙성 회피"
          src={staticFile("film/stars.mp4")}
          from={2342}
          durationInFrames={176}
          trimBefore={54}
          muted
        />
        <Video
          name="빛의 귀환"
          src={staticFile("film/last.mp4")}
          from={2518}
          durationInFrames={114}
          trimBefore={26}
          muted
        />
        <Video
          name="일식 · GLSL"
          src={staticFile("film/halo.mp4")}
          from={2632}
          durationInFrames={368}
          muted
        />
      </Track>
      <Track name="광학 효과와 잔불">
        <Sequence name="두 개의 태양" durationInFrames={267}>
          <Prologue />
        </Sequence>
        <Sequence name="서약의 불씨" from={267} durationInFrames={231}>
          <Dust density={0.34} />
        </Sequence>
        <Sequence
          name="태양의 기사 · 금가루"
          from={1158}
          durationInFrames={166}
        >
          <Dust density={0.63} />
        </Sequence>
        <Sequence
          name="일식의 기사 · 푸른 재"
          from={1324}
          durationInFrames={482}
        >
          <Dust cold density={0.5} />
        </Sequence>
        <Sequence name="홍염" from={2632} durationInFrames={368}>
          <Dust kick={61} />
        </Sequence>
      </Track>
      <Track name="태양과 그림자 · 대사">
        <Inscription
          name="서막"
          from={267}
          durationInFrames={159}
          heading="일식의 성당"
          first="성당의 마지막"
          second="종이 울렸다."
          ice={false}
          right={false}
        />
        <Inscription
          name="태양의 기사"
          from={1158}
          durationInFrames={166}
          heading="태양의 기사"
          first="너도 한때는"
          second="빛을 섬겼을 텐데."
          ice={false}
          right={true}
        />
        <Inscription
          name="일식의 기사"
          from={1324}
          durationInFrames={168}
          heading="일식의 기사"
          first="내가 바로"
          second="그 빛의 그림자다."
          ice={true}
          right={false}
        />
        <Lockup
          name="메인 타이틀"
          from={2693}
          durationInFrames={307}
          title="SUN KNIGHT"
          korean="태양의 기사"
          chapter="일식의 성당"
          call="지금 브라우저에서 플레이"
        />
      </Track>
      <Track name="전환">
        <Transit
          name="첫 일식"
          from={109}
          durationInFrames={36}
          centerX={0.48}
          centerY={0.48}
          radius={391}
          blue
        />
        <Stroke
          name="천구의 빛"
          from={205}
          durationInFrames={19}
          blue={false}
          reverse={false}
        />
        <Transit
          name="열리는 문"
          from={250}
          durationInFrames={36}
          centerX={0.5}
          centerY={0.5}
          radius={486}
          blue={false}
        />
        <Stroke
          name="군단"
          from={418}
          durationInFrames={17}
          blue={false}
          reverse={false}
        />
        <Stroke
          name="녹색 섬광"
          from={692}
          durationInFrames={13}
          blue
          reverse={false}
        />
        <Stroke
          name="파동"
          from={883}
          durationInFrames={15}
          blue={false}
          reverse
        />
        <Transit
          name="방벽의 잔광"
          from={1144}
          durationInFrames={30}
          centerX={0.435}
          centerY={0.52}
          radius={460}
          blue={false}
        />
        <Transit
          name="대답"
          from={1308}
          durationInFrames={34}
          centerX={0.5}
          centerY={0.5}
          radius={370}
          blue
        />
        <Stroke
          name="푸른 불꽃"
          from={1483}
          durationInFrames={19}
          blue
          reverse
        />
        <Stroke
          name="반월"
          from={1798}
          durationInFrames={17}
          blue
          reverse={false}
        />
        <Stroke
          name="균열"
          from={1999}
          durationInFrames={11}
          blue={false}
          reverse
        />
        <Stroke
          name="2단계"
          from={2165}
          durationInFrames={15}
          blue
          reverse={false}
        />
        <Stroke
          name="낙성"
          from={2336}
          durationInFrames={13}
          blue
          reverse={false}
        />
      </Track>
      <Sequence name="프레임과 암전" durationInFrames={3000}>
        <Lens />
      </Sequence>
      <Audio
        name="음악 · 네 개의 주제"
        src={staticFile("audio/main-music.wav")}
        from={0}
        durationInFrames={3000}
        volume={1}
      />
      <Audio
        name="현장음 · 게임 엔진"
        src={staticFile("audio/main-game.wav")}
        from={0}
        durationInFrames={3000}
        volume={1}
      />
      <Audio
        name="사운드 디자인 · 금속과 잔향"
        src={staticFile("audio/main-design.wav")}
        from={0}
        durationInFrames={3000}
        volume={1}
      />
    </AbsoluteFill>
  );
};

const VerticalHead: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill
      style={{
        background: "linear-gradient(#00040cdc,transparent 32%)",
        opacity: interpolate(f, [0, 9, 139, 176], [0.65, 1, 1, 0], {
          extrapolateRight: "clamp",
        }),
      }}
    >
      <Interactive.Div
        name="로고"
        style={{
          position: "absolute",
          top: 170,
          textAlign: "center",
          width: "100%",
          fontSize: 72,
          letterSpacing: 9,
          fontFamily: "Cinzel",
          fontWeight: 500,
          color: "#ffecb9",
          textShadow: "0 2px 5px black,0 0 28px #a47536",
        }}
      >
        SUN KNIGHT
      </Interactive.Div>
      <Interactive.Div
        name="부제"
        style={{
          position: "absolute",
          top: 287,
          textAlign: "center",
          width: "100%",
          fontSize: 36,
          letterSpacing: 14,
          fontFamily: "Cathedral",
          fontWeight: 600,
          color: "#f9d48d",
          textShadow: "0 2px 4px black",
        }}
      >
        일식의 성당
      </Interactive.Div>
    </AbsoluteFill>
  );
};
export const Teaser: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: "#030409" }}>
      <Track name="세로 촬영 · 60 fps">
        <Video
          name="푸른 눈"
          src={staticFile("film/v-eclipse.mp4")}
          from={0}
          durationInFrames={61}
          trimBefore={77}
          muted
        />
        <Video
          name="화염참"
          src={staticFile("film/v-first.mp4")}
          from={61}
          durationInFrames={126}
          trimBefore={3}
          muted
        />
        <Video
          name="플레이 · 태양파와 반격"
          src={staticFile("film/v-guard.mp4")}
          from={187}
          durationInFrames={156}
          trimBefore={57}
          muted
        />
        <Video
          name="일식의 기사"
          src={staticFile("film/v-throne.mp4")}
          from={343}
          durationInFrames={88}
          trimBefore={18}
          muted
        />
        <Video
          name="플레이 · 반월"
          src={staticFile("film/v-crescent.mp4")}
          from={431}
          durationInFrames={153}
          trimBefore={36}
          muted
        />
        <Video
          name="재돌격"
          src={staticFile("film/v-last.mp4")}
          from={584}
          durationInFrames={94}
          trimBefore={26}
          muted
        />
        <Video
          name="일식 · GLSL"
          src={staticFile("film/v-halo.mp4")}
          from={678}
          durationInFrames={222}
          muted
        />
      </Track>
      <Track name="금빛과 불씨">
        <Sequence name="푸른 잔광" durationInFrames={61}>
          <Dust cold density={0.58} />
        </Sequence>
        <Sequence name="왕관" from={343} durationInFrames={88}>
          <Dust cold density={0.41} />
        </Sequence>
        <Sequence name="홍염" from={678} durationInFrames={222}>
          <Dust kick={26} />
        </Sequence>
      </Track>
      <Track name="타이틀">
        <Sequence name="오프닝 제목" durationInFrames={177}>
          <VerticalHead />
        </Sequence>
        <Lockup
          name="세로 타이틀"
          from={704}
          durationInFrames={196}
          title="SUN KNIGHT"
          korean="태양의 기사"
          chapter="일식의 성당"
          call="지금 브라우저에서 플레이"
        />
      </Track>
      <Track name="광학 전환">
        <Stroke
          name="검광"
          from={54}
          durationInFrames={15}
          blue={false}
          reverse={false}
        />
        <Stroke
          name="전진"
          from={180}
          durationInFrames={15}
          blue={false}
          reverse
        />
        <Transit
          name="일식"
          from={331}
          durationInFrames={26}
          centerX={0.5}
          centerY={0.51}
          radius={396}
          blue
        />
        <Stroke name="반월" from={425} durationInFrames={13} blue reverse />
        <Stroke
          name="최후의 일격"
          from={578}
          durationInFrames={13}
          blue={false}
          reverse={false}
        />
      </Track>
      <Sequence name="세로 비네팅" durationInFrames={900}>
        <Lens short />
      </Sequence>
      <Audio
        name="음악 · 일식의 기사"
        src={staticFile("audio/short-music.wav")}
        from={0}
        durationInFrames={900}
        volume={1}
      />
      <Audio
        name="전투 효과음"
        src={staticFile("audio/short-game.wav")}
        from={0}
        durationInFrames={900}
        volume={1}
      />
      <Audio
        name="사운드 디자인"
        src={staticFile("audio/short-design.wav")}
        from={0}
        durationInFrames={900}
        volume={1}
      />
    </AbsoluteFill>
  );
};
