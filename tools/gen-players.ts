/**
 * Generates data/players.json (150 fictional players) from a fixed seed.
 * Run: npx tsx tools/gen-players.ts
 * After generation, players.json is the source of truth and may be hand-edited.
 */
import { writeFileSync } from "node:fs";
import { Rng } from "../sim/rng";
import teams from "../data/teams.json";
import type { BatterStats, Cost, FieldPos, PitcherStats, PlayerDefinition, Position, TeamId, TraitId } from "../sim/types";

const SEED = 20261211;
const COST_SLOTS: Cost[] = [1, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 4, 4, 5];
const BASE: Record<Cost, number> = { 1: 46, 2: 53, 3: 60, 4: 67, 5: 74 };

const FIVE_COST_POS: Record<TeamId, Position> = {
  dragons: "1B", panthers: "SS", whales: "CF", phoenix: "P", giants: "C",
  wolves: "LF", foxes: "2B", rhinos: "3B", bears: "P", sharks: "RF",
};
const EXTRAS: Record<TeamId, FieldPos[]> = {
  dragons: ["1B", "LF", "RF", "3B"], panthers: ["SS", "RF", "C", "LF"], whales: ["CF", "2B", "LF", "1B"],
  phoenix: ["C", "SS", "RF", "1B"], giants: ["SS", "C", "2B", "CF"], wolves: ["LF", "CF", "1B", "2B"],
  foxes: ["CF", "2B", "SS", "LF"], rhinos: ["1B", "3B", "RF", "LF"], bears: ["3B", "RF", "C", "SS"],
  sharks: ["2B", "RF", "CF", "SS"],
};
const SUB_ADJ: Record<FieldPos, FieldPos[]> = {
  C: ["1B"], "1B": ["3B", "LF", "RF"], "2B": ["SS", "3B", "1B"], "3B": ["1B", "SS", "2B"],
  SS: ["2B", "3B"], LF: ["RF", "CF", "1B"], CF: ["LF", "RF"], RF: ["LF", "CF", "1B"],
};
const TEAM_TRAIT: Record<TeamId, TraitId[]> = {
  dragons: ["slugger"], panthers: ["clutch"], whales: ["contactHitter", "clutch"], phoenix: ["veteran", "glove"],
  giants: ["glove"], wolves: ["eye"], foxes: ["speedster"], rhinos: ["slugger"], bears: ["veteran", "clutch"],
  sharks: ["contactHitter"],
};
const POS_TRAIT: Record<FieldPos, TraitId[]> = {
  C: ["glove", "veteran", "eye"], "1B": ["slugger", "clutch", "eye"], "2B": ["contactHitter", "glove", "speedster"],
  "3B": ["slugger", "glove", "clutch"], SS: ["glove", "speedster", "contactHitter"], LF: ["slugger", "contactHitter", "eye"],
  CF: ["speedster", "glove", "contactHitter"], RF: ["slugger", "clutch", "contactHitter"],
};
const TEAM_PITCH_TRAIT: Record<TeamId, TraitId[]> = {
  dragons: ["fireballer", "workhorse"], panthers: ["fireballer", "control"], whales: ["control", "groundball"],
  phoenix: ["fireballer", "fireballer", "workhorse"], giants: ["groundball", "control"], wolves: ["control", "workhorse"],
  foxes: ["groundball", "control"], rhinos: ["fireballer", "groundball"], bears: ["workhorse", "control"],
  sharks: ["control", "groundball"],
};

const LEGENDS: Record<TeamId, [string, string, string][]> = {
  dragons: [
    ["푸른 대포", "한 시즌 41홈런으로 대구의 밤하늘을 바꿔 놓은 4번 타자.", ""],
    ["왕조의 문지기", "왕조 시절 세 번의 우승을 모두 함께한 주장.", ""],
    ["용왕", "푸른 왕조를 연 사나이. 그의 등번호는 대구에서 다시 불리지 않는다.", ""],
  ],
  panthers: [
    ["9회의 사나이", "9회에만 끝내기 안타 11개. 광주 팬들이 마지막까지 자리를 지키는 이유.", ""],
    ["붉은 심장", "부상을 안고 뛴 한국시리즈 7차전의 결승타로 기억된다.", ""],
    ["광주의 맹수", "역전의 팬서스를 상징하는 이름. 영구결번식 날 비가 그쳤다는 전설이 있다.", ""],
  ],
  whales: [
    ["파도타기", "23경기 연속 안타. 부산 타선을 한 줄로 이은 연결고리.", ""],
    ["등대", "15년간 오션 웨일즈의 중심을 지킨 리드오프.", ""],
    ["고래의 노래", "사직 바닷바람을 가르던 스윙. 부산 야구의 낭만 그 자체.", ""],
  ],
  phoenix: [
    ["불꽃 직구", "한 경기 17탈삼진, 리그 기록 보유자.", ""],
    ["잿빛 마술사", "꺾이는 공 하나로 10년을 버틴 기교파 에이스.", ""],
    ["불사조", "팔꿈치 수술 두 번을 딛고 돌아온 영원한 에이스.", ""],
  ],
  giants: [
    ["강철 미트", "도루 저지율 4할. 인천의 안방을 지킨 철벽 포수.", ""],
    ["인천의 성벽", "무실책 시즌 3회. 그라운드의 모든 공이 그를 향했다.", ""],
    ["거인", "스틸 자이언츠 그 자체. 그가 앉은 홈플레이트는 성역이었다.", ""],
  ],
  wolves: [
    ["한밤의 눈", "한 시즌 볼넷 118개. 투수들이 가장 싫어한 타자.", ""],
    ["달빛 리드오프", "출루율 0.450의 리드오프. 밤 경기의 주인공.", ""],
    ["늑대왕", "서울의 밤을 지배한 선구안. 무리를 이끈 영원한 캡틴.", ""],
  ],
  foxes: [
    ["질풍", "시즌 72도루. 1루에 서면 경기장 전체가 숨을 죽였다.", ""],
    ["도루왕", "도루 성공률 9할. 수원의 모든 베이스가 그의 것이었다.", ""],
    ["폭풍의 여우", "스몰볼의 완성자. 번트 하나로 경기를 뒤집던 남자.", ""],
  ],
  rhinos: [
    ["녹색 탱크", "펜스를 부술 듯한 타구 속도로 창원 팬을 열광시켰다.", ""],
    ["돌격대장", "매 타석 풀스윙. 2루타 시즌 최다 기록 보유자.", ""],
    ["창원의 뿔", "그린 라이노스의 첫 우승을 이끈 3루수. 한 방이면 충분했다.", ""],
  ],
  bears: [
    ["천둥 손", "투타 모두 리그 정상급. 고양 야구의 균형추.", ""],
    ["곰의 심장", "2아웃 이후 타율 0.380. 위기에 강한 남자.", ""],
    ["벼락", "고양 썬더 베어스 마운드의 상징. 완투승 41회의 철완.", ""],
  ],
  sharks: [
    ["백상아리", "통산 타율 0.331. 울산 타선의 날카로운 이빨.", ""],
    ["연결고리", "득점권에서 꼭 한 번 이어 주던 2번 타자.", ""],
    ["바다의 포식자", "화이트 샤크스 최초의 영구결번. 컨택의 교과서.", ""],
  ],
};

const SURNAMES = "김김김이이이박박최최정정강조윤장임한오서신권황안송류홍전고문양손배백허남심노하곽성차주우구민진나지엄채원천방공현함변염여추도소석선설마길연위표명기반왕".split("");
const GIVEN = ("민준 서준 도윤 예준 시우 하준 주원 지호 지후 준우 준서 건우 도현 현우 지훈 우진 선우 서진 민재 현준 연우 유준 정우 승우 승현 시윤 준혁 은우 지환 승민 유찬 윤우 민성 준영 시후 진우 지원 수현 재윤 시현 동현 태윤 민우 재원 한결 민혁 재민 성민 우현 태민 성현 재현 영민 상현 동건 태현 정민 기현 성준 호진 경민 동욱 재훈 상우 현수 진혁 종현 석진 영호 대현 정훈 용준 광호 상민 병철 성훈 재석 진호 동하 기태 형준 원석 태호 규민 범수 창민 강민 세훈 영재 주환 도훈 윤호 건희 한솔 이찬 로운 서후 태건 무진 해성 정후 지성 다온 이준 찬영 승호 용호 남규 상훈 인호 경태 규현 은호 시헌 우석 문호 태경").split(" ");
// Avoid accidental collisions with famous real players.
const BLOCKED = new Set(["이승엽", "박찬호", "류현진", "이대호", "김광현", "양현종", "추신수", "이종범", "선동열", "최동원", "김태균", "이정후", "강정호", "박병호", "오승환", "김하성", "양의지", "최정", "나성범", "구자욱", "강백호", "안우진", "고우석", "김현수", "손아섭", "박용택", "이병규", "장성호", "김동주", "정근우"]);

const CAP: Record<Cost, number> = { 1: 82, 2: 86, 3: 90, 4: 95, 5: 99 };
let currentCap = 99;
function clamp(v: number): number {
  return Math.max(20, Math.min(currentCap, Math.round(v)));
}

function genName(rng: Rng, used: Set<string>): string {
  for (let i = 0; i < 1000; i++) {
    const n = rng.pick(SURNAMES) + rng.pick(GIVEN);
    if (used.has(n) || BLOCKED.has(n)) continue;
    used.add(n);
    return n;
  }
  throw new Error("name space exhausted");
}

function batterStats(rng: Rng, cost: Cost, pos: FieldPos, traits: TraitId[], team: TeamId): BatterStats {
  const b = BASE[cost];
  const n = () => rng.range(-8, 8);
  const s: BatterStats = { contact: b + n(), power: b + n(), eye: b + n(), speed: b + n(), fielding: b + n(), arm: b + n() };
  const add = (k: keyof BatterStats, v: number) => (s[k] += v);
  const specialist = cost <= 2 ? 5 : 0;
  traits.forEach((t, i) => {
    const w = i === 0 ? 1 : 0.6;
    switch (t) {
      case "slugger": add("power", (18 + specialist) * w); add("contact", -6 * w); break;
      case "contactHitter": add("contact", (16 + specialist) * w); add("power", -6 * w); break;
      case "eye": add("eye", (18 + specialist) * w); break;
      case "speedster": add("speed", (20 + specialist) * w); add("power", -6 * w); break;
      case "glove": add("fielding", (20 + specialist) * w); add("arm", 10 * w); add("contact", -4 * w); break;
      case "clutch": add("contact", 6 * w); add("power", 6 * w); break;
      case "veteran": add("eye", 8 * w); add("fielding", 5 * w); add("speed", -8 * w); break;
      default: break;
    }
  });
  const posMod: Record<FieldPos, Partial<BatterStats>> = {
    C: { arm: 8, speed: -10, fielding: 5 }, SS: { fielding: 8, arm: 5, speed: 4 }, "2B": { fielding: 5, speed: 3 },
    CF: { speed: 10, fielding: 5 }, "1B": { fielding: -8, power: 6 }, LF: { power: 4 }, RF: { arm: 8, power: 4 }, "3B": { arm: 6, power: 4 },
  };
  for (const [k, v] of Object.entries(posMod[pos])) add(k as keyof BatterStats, v ?? 0);
  const teamMod: Record<TeamId, Partial<BatterStats>> = {
    dragons: { power: 1, contact: -2 }, rhinos: { power: 3, contact: -2 }, sharks: { contact: 3 }, wolves: { eye: 7, contact: 1 }, foxes: { speed: 7, contact: 1 },
    giants: { fielding: 6, arm: 3, contact: 4, power: 2 }, whales: { contact: 3, power: 2 }, panthers: { contact: 3, power: 2 },
    bears: { contact: 5, power: 4, eye: 3 }, phoenix: { contact: 2 },
  };
  for (const [k, v] of Object.entries(teamMod[team])) add(k as keyof BatterStats, v ?? 0);
  return {
    contact: clamp(s.contact), power: clamp(s.power), eye: clamp(s.eye),
    speed: clamp(s.speed), fielding: clamp(s.fielding), arm: clamp(s.arm),
  };
}

function pitcherStats(rng: Rng, cost: Cost, traits: TraitId[], team: TeamId): PitcherStats {
  const b = BASE[cost];
  const n = () => rng.range(-7, 7);
  const s: PitcherStats = { stuff: b + n(), control: b + n(), break: b + n(), stamina: 45 + cost * 4 + n(), fielding: 40 + rng.range(0, 20) };
  traits.forEach((t, i) => {
    const w = i === 0 ? 1 : 0.6;
    if (t === "fireballer") { s.stuff += 18 * w; s.control -= 6 * w; }
    if (t === "control") { s.control += 18 * w; s.stuff -= 4 * w; }
    if (t === "groundball") { s.break += 12 * w; }
    if (t === "workhorse") { s.stamina += 25 * w; }
  });
  if (team === "phoenix") s.stuff += 6;
  if (team === "bears") { s.control += 4; s.stamina += 4; }
  return { stuff: clamp(s.stuff), control: clamp(s.control), break: clamp(s.break), stamina: clamp(s.stamina), fielding: clamp(s.fielding) };
}

function generate(attempt: number): PlayerDefinition[] {
  const rng = new Rng(SEED + attempt * 7919);
  const used = new Set<string>();
  const out: PlayerDefinition[] = [];
  for (const t of teams as { id: TeamId; city: string; nameKo: string }[]) {
    const team = t.id;
    const positions: Position[] = ["P", "P", "P", "C", "1B", "2B", "3B", "SS", "LF", "CF", "RF", ...EXTRAS[team]];
    // fix 5-cost position, shuffle the rest into cost slots
    const five = FIVE_COST_POS[team];
    positions.splice(positions.indexOf(five), 1);
    const rest = rng.shuffle(positions);
    const assigned: Position[] = [...rest.slice(0, 14), five];
    const numbers = rng.shuffle(Array.from({ length: 99 }, (_, i) => i + 1));
    let legendIdx = 0;
    COST_SLOTS.forEach((cost, i) => {
      const pos = assigned[i];
      const id = `${team}-${String(i + 1).padStart(2, "0")}`;
      const name = genName(rng, used);
      const number = numbers[i];
      let traits: TraitId[];
      let stats: BatterStats | PitcherStats;
      let subPositions: FieldPos[] = [];
      currentCap = CAP[cost];
      if (pos === "P") {
        const first = rng.pick(TEAM_PITCH_TRAIT[team]);
        traits = [first];
        if (cost >= 4) {
          const pool = (["fireballer", "control", "workhorse", "groundball"] as TraitId[]).filter((x) => x !== first);
          traits.push(rng.pick(pool));
        }
        stats = pitcherStats(rng, cost, traits, team);
      } else {
        const fp = pos as FieldPos;
        const primary = rng.chance(0.5) ? rng.pick(TEAM_TRAIT[team]) : rng.pick(POS_TRAIT[fp]);
        traits = [primary];
        if (cost >= 3 || rng.chance(0.35)) {
          const pool = [...POS_TRAIT[fp], ...TEAM_TRAIT[team], "veteran", "clutch"].filter((x) => x !== primary) as TraitId[];
          traits.push(rng.pick(pool));
        }
        const subCount = traits.includes("glove") || rng.chance(0.25) ? rng.range(1, 3) : rng.range(0, 2);
        subPositions = rng.shuffle([...SUB_ADJ[fp]]).slice(0, subCount);
        stats = batterStats(rng, cost, fp, traits, team);
      }
      const p: PlayerDefinition = { id, name, teamId: team, number, cost, mainPosition: pos, subPositions, traits, stats };
      if (cost >= 4) {
        const [nick, desc] = LEGENDS[team][legendIdx++];
        p.nickname = nick;
        p.description = cost === 5
          ? `${desc} 등번호 ${number}번은 ${t.city} ${t.nameKo}의 영구결번이다.`
          : `${t.city} ${t.nameKo}의 레전드. ${desc}`;
      }
      out.push(p);
    });
  }
  return out;
}

function valid(players: PlayerDefinition[]): boolean {
  const c1 = players.filter((p) => p.cost === 1);
  const need: Position[] = ["P", "C", "1B", "2B", "3B", "SS", "LF", "CF", "RF"];
  for (const pos of need) {
    const n = c1.filter((p) => p.mainPosition === pos).length;
    if (n < (pos === "P" ? 3 : 2)) return false;
  }
  // every cost tier >= 2 should have at least one pitcher (shop variety)
  for (const cost of [2, 3, 4] as Cost[]) {
    if (!players.some((p) => p.cost === cost && p.mainPosition === "P")) return false;
  }
  return true;
}

let attempt = 0;
let players = generate(attempt);
while (!valid(players)) players = generate(++attempt);
writeFileSync(new URL("../data/players.json", import.meta.url), JSON.stringify(players, null, 1) + "\n");
const byPos: Record<string, number> = {};
players.filter((p) => p.cost === 1).forEach((p) => (byPos[p.mainPosition] = (byPos[p.mainPosition] ?? 0) + 1));
console.log(`players.json written: ${players.length} players (attempt ${attempt}). cost-1 positions:`, byPos);
