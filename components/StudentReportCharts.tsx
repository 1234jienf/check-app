"use client";

import { useId, useState } from "react";
import {
  monday, shiftDay, shortDay, subjectNames, type DatedNote, type Homework, type Score, type Subject,
} from "@/lib/studentHistory";
import styles from "./StudentReport.module.css";

const subjects: Subject[] = ["korean", "english"];
const number = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 1 });

function amount(value: number | undefined, unit: string) {
  return value === undefined ? "—" : number.format(value) + unit;
}

function totals(rows: Homework[]) {
  return rows.reduce((sum, row) => ({
    assigned: sum.assigned + Number(row.assigned), completed: sum.completed + Number(row.completed),
  }), { assigned: 0, completed: 0 });
}

type SymbolName = "book" | "pencil" | "trend" | "chat";
function Metric({ icon, label, value, hint }: { icon: SymbolName; label: string; value: string; hint: string }) {
  const paths: Record<SymbolName, string> = {
    book: "M3 4h5a4 4 0 0 1 4 3 4 4 0 0 1 4-3h5v14h-5a4 4 0 0 0-4 2 4 4 0 0 0-4-2H3z M12 7v13",
    pencil: "M4 20h4L20 8l-4-4L4 16z M13 7l4 4 M4 16l4 4",
    trend: "M3 4v15h18 M6 14l5-5 4 3 6-7",
    chat: "M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-6 4v-4H3V6a2 2 0 0 1 2-2z M7 9h10 M7 12h7",
  };
  return <div className={styles.metric}>
    <span className={styles.metricLabel}><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"
      fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={paths[icon]} /></svg>{label}</span>
    <strong>{value}</strong><span className={styles.meta}>{hint}</span>
  </div>;
}

function HomeworkChart({ rows }: { rows: Homework[] }) {
  const { assigned, completed } = totals(rows);
  if (!assigned) return <p className={styles.empty}>이 주에 배정된 숙제가 없습니다.</p>;
  const rate = 100 * completed / assigned;
  return <>
    <div className={styles.donutRow}>
      <div className={styles.donut} role="img" aria-label={`숙제 이행률 ${Math.round(rate)}%, 완료 ${completed}개, 남은 숙제 ${assigned - completed}개`}
        style={{ background: `conic-gradient(var(--completed) 0% ${rate}%, var(--incomplete) ${rate}% 100%)` }}>
        <div><strong>{Math.round(rate)}<small>%</small></strong><span>이행률</span></div>
      </div>
      <dl className={styles.legend}>
        <div><dt><i />완료</dt><dd>{completed}개</dd></div>
        <div><dt><i />남은 숙제</dt><dd>{assigned - completed}개</dd></div>
      </dl>
    </div>
    <div className={styles.bySubject}>{subjects.map(s => {
      const summary = totals(rows.filter(row => row.subject === s));
      const percent = summary.assigned ? Math.round(100 * summary.completed / summary.assigned) : undefined;
      return <div key={s} aria-label={`${subjectNames[s]} 숙제 ${summary.assigned ? percent + "% 완료" : "배정 없음"}`}>
        <span>{subjectNames[s]}</span><div className={styles.track}><i style={{ width: (percent ?? 0) + "%" }} /></div>
        <strong>{amount(percent, "%")}</strong></div>;
    })}</div>
  </>;
}

type Point = { week: string; count: number; average: number | null };

function TrendPlot({ points }: { points: Point[] }) {
  const [activeWeek, setActiveWeek] = useState("");
  const gradient = useId();
  const x = (i: number) => 39 + i * (423 / (points.length - 1));
  const y = (v: number) => 133 - v * 1.13;
  const last = points.filter(p => p.average !== null).at(-1);
  const active = points.find(p => p.week === activeWeek && p.average !== null) ?? last;
  if (!active) return <p className={styles.empty}>최근 6주에 채점된 시험이 없습니다.</p>;

  // Each stretch ends at a missing week. Isolated observations stay visible as dots.
  const segments: string[][] = [];
  points.forEach((p, i) => {
    if (p.average === null) return;
    if (i === 0 || points[i - 1].average === null) segments.push([]);
    segments[segments.length - 1].push(x(i) + "," + y(p.average));
  });
  return <>
    <svg className={styles.plot} viewBox="0 0 486 160" role="group" aria-label="주별 평균 시험 점수, 100점 만점">
      <defs><linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#3c889a" stopOpacity=".14"/><stop offset="100%" stopColor="#3c889a" stopOpacity=".01"/>
      </linearGradient></defs>
      {[0, 25, 50, 75, 100].map(t => <g key={t} aria-hidden="true">
        <line x1="33" x2="468" y1={y(t)} y2={y(t)} stroke="#e2e9e7" strokeDasharray={t ? "3 4" : undefined} />
        <text x="25" y={y(t) + 4} textAnchor="end">{t}</text>
      </g>)}
      {segments.map(seg => <g key={seg[0]} aria-hidden="true">
        <polygon points={seg[0].split(",")[0] + ",133 " + seg.join(" ") + " " + seg[seg.length - 1].split(",")[0] + ",133"} fill={`url(#${gradient})`}/>
        <polyline points={seg.join(" ")} fill="none" stroke="#307789" strokeWidth="3" strokeLinejoin="round"/>
      </g>)}
      {points.map((p, i) => <g key={p.week}>
        <text aria-hidden="true" x={x(i)} y="155" textAnchor="middle">{shortDay(p.week)}</text>
        {p.average !== null && <g role="button" tabIndex={0} aria-pressed={active.week === p.week}
          aria-label={`${p.week} 평균 ${number.format(p.average)}점, 시험 ${p.count}회`}
          className={styles.point} onFocus={() => setActiveWeek(p.week)} onMouseEnter={() => setActiveWeek(p.week)}
          onClick={() => setActiveWeek(p.week)} onKeyDown={e => {
            if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setActiveWeek(p.week); }
          }}>
          <circle cx={x(i)} cy={y(p.average)} r="10" fill="transparent"/>
          {active.week === p.week && <circle cx={x(i)} cy={y(p.average)} r="8" fill="#d3e8e9"/>}
          <circle cx={x(i)} cy={y(p.average)} r="4" fill="white" stroke="#307789" strokeWidth="2.5"/>
        </g>}
      </g>)}
    </svg>
    <p className={styles.chartReading}><i />{shortDay(active.week)} 주<strong>평균 {number.format(active.average!)}점</strong><span>시험 {active.count}회</span></p>
  </>;
}

function TrendChart({ rows, week }: { rows: Score[]; week: string }) {
  const [kind, setKind] = useState<"mock" | "quiz">("mock");
  const [preferredSubject, setSubject] = useState<Subject>("korean");
  const category = rows.filter(r => kind === "mock" ? r.kind === "mock" : r.kind !== "school" && r.kind !== "mock");
  const available = subjects.filter(s => category.some(r => r.subject === s && r.score !== null));
  const subject = available.includes(preferredSubject) ? preferredSubject : available[0];
  const matching = category.filter(r => r.subject === subject && r.score !== null);
  const points = Array.from({ length: 6 }, (_, i) => {
    const start = shiftDay(week, (i - 5) * 7);
    const entries = matching.filter(r => monday(r.exam_date) === start);
    return { week: start, count: entries.length,
      average: entries.length ? entries.reduce((sum, r) => sum + Number(r.score), 0) / entries.length : null };
  });
  return <>
    <div className={styles.trendControls}>
      <div className={styles.period} role="group" aria-label="시험 그래프 종류">
        <button type="button" aria-pressed={kind === "mock"} onClick={() => setKind("mock")}>모의고사</button>
        <button type="button" aria-pressed={kind === "quiz"} onClick={() => setKind("quiz")}>쪽지시험</button>
      </div>
      {subject && <select aria-label="그래프 과목" value={subject} onChange={e => setSubject(e.target.value as Subject)}>
        {available.map(s => <option key={s} value={s}>{subjectNames[s]}</option>)}
      </select>}
    </div>
    <p className={styles.meta}>선택한 주까지 최근 6주 · 주별 평균 점수</p>
    <TrendPlot key={kind + subject} points={points}/>
  </>;
}

export default function StudentReportCharts({ homework, exams, notes, week, loading }: {
  homework?: Homework[]; exams?: Score[]; notes?: DatedNote[]; week: string; loading: boolean;
}) {
  const hw = homework && totals(homework);
  const thisWeek = exams?.filter(r => r.exam_date >= week && r.kind !== "school");
  const mocks = thisWeek?.filter(r => r.kind === "mock");
  const quizzes = thisWeek?.filter(r => r.kind !== "mock");
  const gradedHint = (rows?: Score[]) => rows ? "채점 완료 " + rows.filter(r => r.score !== null).length + "회" : "채점 기록 집계";
  const status = loading ? "기록을 불러오는 중…" : "기록을 불러오지 못했습니다.";
  return <>
    <div className={styles.metrics}>
      <Metric icon="book" label="배정 숙제" value={amount(hw?.assigned, "개")} hint={hw ? `완료 ${hw.completed}개` : "주간 과제"} />
      <Metric icon="trend" label="모의고사" value={amount(mocks?.length, "회")} hint={gradedHint(mocks)} />
      <Metric icon="pencil" label="쪽지시험" value={amount(quizzes?.length, "회")} hint={gradedHint(quizzes)} />
      <Metric icon="chat" label="학부모 상담" value={amount(notes?.length, "회")} hint="선택한 주의 상담" />
    </div>
    <div className={styles.charts}>
      <section className={styles.panel}><h3>숙제 이행률</h3><p className={styles.meta}>월요일~일요일 배정 숙제 기준</p>
        {homework ? <HomeworkChart rows={homework} /> : <p className={styles.empty}>{status}</p>}
      </section>
      <section className={styles.panel}><h3>시험 성적 변화</h3>
        {exams ? <TrendChart rows={exams} week={week} /> : <p className={styles.empty}>{status}</p>}
      </section>
    </div>
  </>;
}
