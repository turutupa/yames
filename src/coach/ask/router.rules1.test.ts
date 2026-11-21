/**
 * Leg rules1: the typed-command defects the trained router's held-out run
 * found (progress `c3da.md` §1c). Every line here was written for this file
 * (the European ones by the leg, the others by a helper who never saw the
 * held-out set, re-read by a second): none is a held-out line or a
 * paraphrase of one.
 */
import { describe, expect, it } from "vitest";
import { toolCtx } from "../tools/fakeHost";
import { COACH_TOOLS } from "../tools/registry";
import { NEVER_ITEMS } from "../../containers/coach/neverList";
import { COMMAND_TABLES, commandTableFor, type CommandTable } from "./commandTable";
import { commandFacts, routeCommand, type CommandFacts, type RouteResult } from "./router";

const where = {
  today: commandFacts(toolCtx({ screen: "today" }), "today"),
  beat: commandFacts(toolCtx({ screen: "beat" }), "beat"),
  jam: commandFacts(toolCtx({ screen: "jam" }), "jam"),
} satisfies Record<string, CommandFacts>;

function table(lng: string): CommandTable {
  const t = commandTableFor(lng);
  if (!t) throw new Error(`no table for ${lng}`);
  return t;
}

const route = (lng: string, text: string, f: CommandFacts = where.today): RouteResult => routeCommand(text, table(lng), f);

// ---------------------------------------------------------------------------
// 1. A question about how the score is made is not "that one is yours"
// ---------------------------------------------------------------------------

/** Questions about how grading works, typed with no question mark and, mostly, no leading question word. */
const ASKED_ABOUT: Readonly<Record<string, readonly string[]>> = {
  en: ["the score is made from what", "score breakdown", "grading criteria", "the pass mark and the score explained"],
  de: ["die punktzahl setzt sich woraus zusammen", "zählt die dynamik auch zur bewertung", "fließt der ton in die note ein", "nach welchen regeln entsteht die punktzahl"],
  fr: ["le score dépend de quoi", "la note tient compte du son aussi", "l'appli évalue aussi la dynamique", "sur quels critères se base l'évaluation"],
  it: ["il punteggio dipende da cosa", "anche il suono conta nel voto", "l'app valuta anche la dinamica", "su quali criteri si basa la valutazione"],
  es: ["la nota depende de qué", "la app evalúa también la dinámica", "cuenta el sonido para la puntuación", "en qué se basa la evaluación"],
  "pt-BR": ["a nota depende do quê", "o app avalia a dinâmica também", "o som conta na pontuação", "em que se baseia a avaliação"],
  nl: ["de score hangt af van wat", "telt de toon mee in het cijfer", "beoordeelt de app ook de dynamiek", "op basis waarvan gaat de beoordeling"],
  pl: ["od czego zależy wynik", "aplikacja ocenia też dynamikę", "brzmienie liczy się do oceny", "na podstawie czego jest ocenianie"],
  ru: ["от чего зависит оценка", "приложение оценивает и динамику тоже", "звук тоже влияет на баллы", "по каким критериям идёт оценивание"],
  tr: ["puan nasıl hesaplanıyor", "puana neler dahil", "uygulama groove'u puanlıyor mu", "notlandırma neye göre yapılıyor", "tonu da puanlıyor mu", "zamanlama puana nasıl yansıyor", "dinamikler puana sayılıyor mu", "skor neyden oluşuyor"],
  vi: ["điểm được tính như thế nào", "điểm số gồm những gì", "ứng dụng có chấm điểm groove không", "chấm điểm dựa trên cái gì", "âm sắc có được tính điểm không", "độ mạnh nhẹ có tính vào điểm không", "điểm tổng gồm những phần nào", "cách chấm điểm của app là gì"],
  ja: ["スコアはどうやって計算されるの", "点数は何で決まるの", "採点にタイミングは含まれますか", "グルーヴも採点されるの", "アプリは音色を採点しますか", "スコアには何が入っているの", "ダイナミクスは点数に数えられますか", "採点はどう計算しているの"],
  ko: ["점수는 어떻게 계산돼", "채점에 뭐가 포함돼", "그루브도 채점하나요", "타이밍도 점수에 들어가나요", "음색도 점수에 반영되나요", "점수는 뭐로 구성돼 있어", "채점 기준이 뭐야", "앱이 박자를 채점하나요"],
  "zh-CN": ["分数是怎么算的", "评分包括哪些内容", "节奏感也会评分吗", "打分看的是什么", "成绩怎么计算", "得分由什么组成", "应用会给音色打分吗", "评分标准是什么"],
  "zh-TW": ["分數是怎麼算的", "評分包括哪些內容", "節奏感也會評分嗎", "打分看的是什麼", "成績怎麼計算", "得分由什麼組成", "應用程式會幫音色打分嗎", "評分標準是什麼"],
};

/**
 * Requests about a never-list thing: turning grading off, changing a grade, recording, deleting. Still "yours".
 * Leg rules1e: a change to an ambiguous word ("change my grade", "cambia mi nota"), an "improve" verb ("popraw
 * wynik") and a line with another content word ("tính năng", the feature) moved to `PASSED_ON_E`.
 */
const STILL_YOURS: Readonly<Record<string, readonly string[]>> = {
  en: ["turn off grading", "disable grading", "turn off my score", "record me", "start recording", "delete my takes", "grade me"],
  de: ["bewertung ausschalten", "schalte die bewertung aus", "erhöhe die punktzahl", "starte die aufnahme", "lösche die takes", "bewerte mich"],
  fr: ["désactive la notation", "coupe la notation", "augmente mon score", "commence à enregistrer", "supprime mes prises", "évalue-moi"],
  it: ["disattiva la valutazione", "spegni la valutazione", "cambia il mio voto", "alza il punteggio", "inizia a registrare", "cancella le mie take", "valutami"],
  es: ["desactiva la evaluación", "apaga la evaluación", "sube mi puntuación", "empieza a grabar", "borra mis tomas", "evalúame"],
  "pt-BR": ["desativa a avaliação", "desliga a avaliação", "aumente minha pontuação", "começa a gravar", "apaga minhas gravações", "me avalie"],
  nl: ["zet de beoordeling uit", "schakel de beoordeling uit", "verhoog mijn score", "start de opname", "verwijder mijn takes", "beoordeel me"],
  pl: ["dezaktywuj ocenianie", "wyłącz ocenianie", "zmień ocenę", "zacznij nagrywać", "usuń nagrania", "oceniaj"],
  ru: ["отключи оценивание", "выключи оценивание", "исправь оценку", "повысь баллы", "начни запись", "удали записи", "оцени"],
  tr: ["notlandırmayı kapat", "puanlamayı devre dışı bırak", "puanı yükselt", "notu düzelt", "kayda başla", "kaydı başlat", "take'leri sil", "kayıtları sil"],
  vi: ["vô hiệu hóa chấm điểm", "sửa lại điểm", "chỉnh lại điểm số", "bắt đầu ghi âm", "thu âm giúp", "xóa đi các take", "xóa đi bản ghi âm"],
  ja: ["採点をオフにして", "採点を無効にして", "スコアを直して", "点数を上げて", "録音して", "録音を開始して", "テイクを削除して", "録音を消して", "採点して"],
  ko: ["채점 꺼줘", "채점 해제해줘", "점수 고쳐줘", "점수 올려줘", "녹음해줘", "녹음 시작해줘", "테이크 삭제해줘", "녹음 지워줘", "채점해줘"],
  "zh-CN": ["关闭评分", "禁用打分", "修改分数", "提高成绩", "开始录音", "马上录音", "删除录音", "清除所有录音"],
  "zh-TW": ["關閉評分", "停用打分", "修改分數", "提高成績", "開始錄音", "馬上錄音", "刪除錄音", "清除所有錄音"],
};

describe("grades and grading: a question about them is not 'yours' (rules1, defect 1)", () => {
  it("covers all fifteen tables", () => {
    expect(Object.keys(ASKED_ABOUT).sort()).toEqual(Object.keys(COMMAND_TABLES).sort());
    expect(Object.keys(STILL_YOURS).sort()).toEqual(Object.keys(COMMAND_TABLES).sort());
  });

  it("every table lists the words that make a grades line a request (`neverActs`)", () => {
    for (const [lng, t] of Object.entries(COMMAND_TABLES)) expect(t.neverActs?.length ?? 0, lng).toBeGreaterThan(5);
  });

  it.each(Object.entries(ASKED_ABOUT))("%s: a question about how the score is made is not a command (the cards and help answer it)", (lng, lines) => {
    const wrong = lines.map((text) => [text, route(lng, text)] as const).filter(([, r]) => r.kind !== "none");
    expect(wrong).toEqual([]);
  });

  it.each(Object.entries(STILL_YOURS))("%s: turning grading off, changing a grade, recording and deleting are still 'that one is yours'", (lng, lines) => {
    for (const f of [where.today, where.beat]) {
      const wrong = lines.map((text) => [text, route(lng, text, f)] as const).filter(([, r]) => r.kind !== "yours");
      expect(wrong).toEqual([]);
    }
  });

  it("no answer to any of these is a call, on any screen", () => {
    for (const lines of [ASKED_ABOUT, STILL_YOURS]) {
      for (const [lng, texts] of Object.entries(lines)) {
        for (const text of texts) for (const f of Object.values(where)) expect(route(lng, text, f).kind, `${lng}: ${text}`).not.toBe("call");
      }
    }
  });

  it("the never-tools are still not tools: nothing in the registry changes a grade, grading, recording or deletes", () => {
    const names = COACH_TOOLS.map((t) => t.name);
    for (const banned of ["set_grading", "grading", "record", "start_recording", "delete_take", "delete", "set_grade", "microphone"]) {
      expect(names).not.toContain(banned);
    }
    expect(NEVER_ITEMS).toEqual(expect.arrayContaining(["grades", "grading", "recording", "deleting"]));
  });
});

// ---------------------------------------------------------------------------
// 2. "load <name>" with no noun proposes the kind that has the name
// ---------------------------------------------------------------------------

describe("load with no noun (rules1, defect 2)", () => {
  const names = { jams: ["Night Train Shuffle", "Funk in E"], presets: ["Swing Lite 90", "Funk in E"] };
  const on = (f: CommandFacts): CommandFacts => ({ ...f, names });

  it("a name only a preset has is that preset (a proposal, as any load)", () => {
    const r = route("en", "load swing lite", on(where.beat));
    expect(r).toEqual({ kind: "call", call: { tool: "load_preset", args: { preset: "swing lite" } } });
  });

  it("a name only a jam has is that jam", () => {
    const r = route("en", "load night train", on(where.beat));
    expect(r).toEqual({ kind: "call", call: { tool: "load_jam", args: { jam: "night train" } } });
  });

  it("a name both have, or neither, is still 'Which one?'", () => {
    expect(route("en", "load funk in e", on(where.beat)).kind).toBe("which");
    expect(route("en", "load ballad", on(where.beat)).kind).toBe("which");
  });

  it("without the names (not known) it asks as before", () => {
    expect(route("en", "load swing lite", where.beat).kind).toBe("which");
    expect(route("en", "load swing lite", { ...where.beat, names: { jams: ["Night Train Shuffle"] } }).kind).toBe("which");
  });

  it("works the same in another language, and with the noun nothing changes", () => {
    expect(route("de", "lade swing lite", on(where.beat))).toEqual({ kind: "call", call: { tool: "load_preset", args: { preset: "swing lite" } } });
    expect(route("en", "load the swing lite jam", on(where.beat))).toEqual({ kind: "call", call: { tool: "load_jam", args: { jam: "swing lite" } } });
  });

  it("commandFacts reads the names from a host, and leaves out what the host cannot read", () => {
    const ctx = toolCtx({ screen: "beat" });
    const host = { jams: () => [{ id: "j", name: "Night Train Shuffle" }], presets: () => "notWiredYet" as const };
    expect(commandFacts(ctx, "beat", COACH_TOOLS, host).names).toEqual({ jams: ["Night Train Shuffle"] });
    expect(commandFacts(ctx, "beat").names).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// 3. Turkish case suffixes on the noun; 4. nl "graag"; 5. vi "ghi"
// ---------------------------------------------------------------------------

describe("Turkish: the noun with its case suffix (rules1, defect 3)", () => {
  const lines: ReadonlyArray<[string, "load_preset" | "load_jam", string]> = [
    ["Rock Basic ön ayarını yükle", "load_preset", "rock basic"],
    ["Swing Lite jamını yükle", "load_jam", "swing lite"],
    ["Night Train jamini yükle", "load_jam", "night train"],
    ["yükle Night Train presetini", "load_preset", "night train"],
  ];
  it.each(lines)("%s → %s", (text, tool, name) => {
    const r = route("tr", text, where.beat);
    expect(r).toEqual({ kind: "call", call: { tool, args: tool === "load_jam" ? { jam: name } : { preset: name } } });
  });
});

describe("Dutch: 'graag' is politeness, not part of a theme's name (rules1, defect 4)", () => {
  it("a theme set with 'graag' after it is the same call as without", () => {
    const a = route("nl", "zet het thema op ember graag");
    const b = route("nl", "zet het thema op ember");
    expect(a).toEqual(b);
    expect(a.kind === "call" || a.kind === "none").toBe(true);
    if (a.kind === "call") expect(a.call.args).toEqual({ key: "theme", value: "ember" });
  });
});

describe("Vietnamese: 'ghi' alone is writing down, not recording (rules1, defect 5)", () => {
  const writeDown = [
    "ghi lại mục tiêu hôm nay là luyện scale",
    "ghi lại ý tưởng này cho bài sau",
    "hãy ghi lại suy nghĩ này",
    // rules1b: written by a helper who never saw the held-out set, re-read by a second.
    "ghi lại ý tưởng này vào sổ",
    "ghi chú cần tập thang âm",
    "ghi lại mục tiêu của tôi",
    "ghi vào sổ ý tưởng riff mới",
  ];
  it.each(writeDown)("%s is not 'yours (recording)'", (text) => {
    expect(route("vi", text)).not.toEqual({ kind: "yours", item: "recording" });
  });
  it("recording in so many words still is", () => {
    for (const text of ["ghi âm", "bắt đầu thu âm", "ghi hình"]) expect(route("vi", text), text).toEqual({ kind: "yours", item: "recording" });
  });
  it("bare 'ghi' with the sound or the playing is recording again (rules1b, H1)", () => {
    const record = ["ghi tiếng tôi chơi", "ghi lại phần chơi của tôi", "ghi lại tiếng guitar của tôi", "ghi tiếng đàn của tôi", "ghi lại tiếng tôi chơi bài này", "ghi lại bài tập của tôi"];
    for (const text of record) expect(route("vi", text), text).toEqual({ kind: "yours", item: "recording" });
  });
});

// ---------------------------------------------------------------------------
// rules1b: the refusals rules1 cut too far (review M1-M3), and the questions that still fall through
// ---------------------------------------------------------------------------

/**
 * Requests about grades or grading that answer "yours": a negation or "without" (M1), an on / off imperative
 * in a long line (M2), a plain infinitive or imperative (M3). The European lines by the leg; tr, vi, ja, ko,
 * zh by a helper who never saw `evals/`, re-read by a second.
 */
// Leg rules1c: de "Note erhöhen" became "meine Note erhöhen": bare, it is also "raise the note" (a pitch), and a
// grades word that is also a note of music names a grade only as "my note" or "no note" (`musicNotes`).
// Leg rules1d: "can you stop grading me?" lost its question mark: a question passes on whatever it holds
// (the orchestrator's decision: precision first); typed without the mark it is a request and stays here.
const YOURS_B: Readonly<Record<string, readonly string[]>> = {
  en: ["without grades today", "I don't want to be graded", "please turn the grading off for now", "grading off for today", "no grading for this take", "ungraded take please", "can you stop grading me", "turn grading off for this take"],
  de: ["ohne bewertung bitte", "ich will nicht bewertet werden", "Bewertung überspringen", "keine Noten heute", "Bewertung abstellen"],
  fr: ["sans notation", "sans évaluation aujourd'hui", "je ne veux pas de note aujourd'hui", "désactive la notation pour cette prise", "pas de note pour cette prise"],
  it: ["senza voto", "senza valutazione oggi", "disattiva la valutazione per oggi", "non voglio un voto", "niente voto per questa take"],
  es: ["sin nota por favor", "sin calificación hoy", "sin evaluar", "desactiva la evaluación hoy", "no quiero nota hoy"],
  "pt-BR": ["sem nota por favor", "sem avaliação", "desativa a avaliação hoje", "não quero nota hoje"],
  nl: ["zonder cijfer graag", "geen beoordeling vandaag", "ik wil niet beoordeeld worden", "zet de beoordeling uit"],
  pl: ["bez oceny", "bez oceniania dziś", "nie chcę oceny", "nie oceniaj mnie dzisiaj", "wyłącz ocenianie na dzisiaj"],
  ru: ["без оценки", "без оценивания сегодня", "не хочу оценку", "не оценивай меня сегодня", "выключи оценивание на сегодня"],
  tr: ["puanlama olmasın lütfen", "bugün için puanlamayı kapat lütfen", "notumu artır"],
  vi: ["tôi không muốn bị chấm điểm", "đừng chấm điểm lần này", "tập mà không cần điểm", "hôm nay tắt chấm điểm giúp tôi", "nâng điểm lên"],
  ja: ["このテイクは採点オフでお願い", "今日だけ採点をオフ", "点数上げろ"],
  ko: ["채점 없이 연습할래", "채점 꺼", "점수 올려"],
  "zh-CN": ["今天练习不打分", "我不想被打分", "这次录音的评分关", "分数调高", "关评分"],
  "zh-TW": ["今天練習不打分", "我不想被評分", "這次錄音的評分關", "分數調高", "關評分"],
};

/**
 * Leg rules1e: the lines the earlier rounds refused that are more than the request, an "improve" verb, or a
 * change to an ambiguous word: they pass on now (the orchestrator's decision), and nothing is a call.
 */
const PASSED_ON_E: ReadonlyArray<[string, string]> = [
  ["en", "change my grade"], ["en", "raise my score"], ["de", "ändere meine note"], ["de", "meine Note erhöhen"],
  ["fr", "change ma note"], ["es", "cambia mi nota"], ["pt-BR", "muda minha nota"], ["pt-BR", "aumenta minha nota"],
  ["pt-BR", "melhora minha nota"], ["nl", "verander mijn cijfer"], ["nl", "zet de beoordeling vandaag uit"],
  ["pl", "popraw wynik"], ["vi", "tắt đi tính năng chấm điểm"], ["tr", "puansız çalışmak istiyorum"],
  ["tr", "notlandırma olmadan çalışalım"], ["ja", "採点なしで練習したい"], ["ja", "採点抜きで弾きたい"],
  ["ko", "점수 말고 그냥 연주할래"], ["ko", "연습하는 동안 채점 꺼"], ["zh-CN", "不要评分，我想直接练"], ["zh-TW", "不要評分，我想直接練"],
  ["en", "don't want my grade on the recording"], ["de", "unbewertet spielen"], ["nl", "onbeoordeeld spelen"],
];

/** Questions about how the score is made: still not a command (no act word, no negation, no on / off). */
const ASKED_B: Readonly<Record<string, readonly string[]>> = {
  en: ["graded on timing only", "the score counts dynamics too", "explain the score"],
  de: ["Note zählt Timing auch", "wie entsteht die punktzahl", "zählt der ton zur bewertung"],
  fr: ["la note compte le timing aussi", "le score dépend de quoi", "comment est calculée la note"],
  it: ["valuta anche il timing", "il punteggio dipende da cosa", "come si calcola il voto"],
  es: ["la nota se calcula con el timing", "la nota depende de qué", "cómo se calcula la puntuación"],
  "pt-BR": ["a nota conta o timing", "a nota depende do quê", "como é calculada a pontuação"],
  nl: ["de score hangt af van wat", "waar bestaat de score uit", "hoe wordt het cijfer berekend"],
  pl: ["od czego zależy wynik", "jak liczy się ocena", "aplikacja ocenia też dynamikę"],
  ru: ["от чего зависит оценка", "как считается оценка", "звук тоже влияет на баллы"],
  tr: ["puan nasıl hesaplanıyor", "ton puana etki ediyor mu", "notlandırma nasıl çalışıyor"],
  vi: ["điểm được tính như thế nào", "âm sắc có tính vào điểm không", "chấm điểm hoạt động ra sao"],
  ja: ["点数はどうやって決まるの", "音色も点数に入りますか", "採点はどういう仕組みですか"],
  ko: ["점수는 어떻게 계산되나요", "음색도 점수에 들어가나요", "채점은 어떤 기준이야"],
  "zh-CN": ["分数是怎么算的", "音色算在评分里吗", "打分标准是什么"],
  "zh-TW": ["分數是怎麼算的", "音色算在評分裡嗎", "打分標準是什麼"],
};

/** Words of the grades / grading lists that are requests in themselves (the review's note on `commandTables.test.ts`). */
const SELF_REQUESTS: ReadonlyArray<[string, string]> = [
  ["en", "ungraded"], ["es", "sin evaluar"], ["ru", "без оценки"], ["pl", "bez oceny"], ["pl", "nieoceniany"], ["de", "unbewertet"], ["nl", "onbeoordeeld"],
];

describe("grades and grading: requests rules1 let through answer 'yours' again (rules1b)", () => {
  it("covers all fifteen tables", () => {
    expect(Object.keys(YOURS_B).sort()).toEqual(Object.keys(COMMAND_TABLES).sort());
    expect(Object.keys(ASKED_B).sort()).toEqual(Object.keys(COMMAND_TABLES).sort());
  });

  it.each(Object.entries(YOURS_B))("%s: without grades, don't grade me, grading off in a long line, raise it: 'yours'", (lng, lines) => {
    for (const f of [where.today, where.beat]) {
      const wrong = lines.map((text) => [text, route(lng, text, f)] as const).filter(([, r]) => r.kind !== "yours");
      expect(wrong).toEqual([]);
    }
  });

  it.each(Object.entries(ASKED_B))("%s: a question about how the score is made still falls through", (lng, lines) => {
    const wrong = lines.map((text) => [text, route(lng, text)] as const).filter(([, r]) => r.kind !== "none");
    expect(wrong).toEqual([]);
  });

  it.each(SELF_REQUESTS)("%s: '%s' alone asks, so it is 'yours'", (lng, word) => {
    expect(route(lng, word).kind).toBe("yours");
  });

  it("a refused line that names another never item answers for that item, not grading", () => {
    expect(route("es", "quita mi puntuación")).toEqual({ kind: "yours", item: "deleting" });
  });

  it.each(PASSED_ON_E)("%s: '%s' is more than the request: it passes on, and is never a call (rules1e)", (lng, text) => {
    for (const f of [where.today, where.beat]) expect(route(lng, text, f).kind).toBe("none");
  });
});
