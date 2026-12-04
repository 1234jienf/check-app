"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import Link from "next/link";
import GradeMonthList from "@/components/GradeMonthList";
import WorkGradeFilter from "@/components/WorkGradeFilter";
import { workGrade, type WorkGrade } from "@/lib/workGrade";

export default function OtherPassageList({ grade, unassignedOnly, registrationQuery }: {
  grade: WorkGrade | null;
  unassignedOnly: boolean;
  registrationQuery: string;
}) {
  const heading = unassignedOnly ? "학년 미지정 기타 지문" : "기타";
  const [passages, setPassages] = useState<any[]>([]);
  const [filteredPassages, setFilteredPassages] = useState<any[]>([]);
  const [selectedGrade, setSelectedGrade] = useState<WorkGrade | null>(grade);
  const registrationParams = new URLSearchParams(registrationQuery);
  if (selectedGrade !== null) registrationParams.set("grade", String(selectedGrade));
  const registrationUrl = "/admin/passages/new/other" + (registrationParams.size ? "?" + registrationParams.toString() : "");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [selectedLiteraryType, setSelectedLiteraryType] = useState<string>("all");
  const [selectedSubCategory, setSelectedSubCategory] = useState<string>("all");
  const [selectedTextbook, setSelectedTextbook] = useState<string>("all"); // 교재 필터
  const [selectedChapter, setSelectedChapter] = useState<string>("all"); // 챕터 필터
  const [searchQuery, setSearchQuery] = useState<string>("");

  // 토글 상태
  const [expandedYear, setExpandedYear] = useState<number | null>(null);
  const [selectedSubject, setSelectedSubject] = useState<"korean" | "english">("korean");

  useEffect(() => {
    const load = async () => {
      // 세션에서 선택한 과목 확인
      const savedSubject = typeof window !== 'undefined' ? sessionStorage.getItem('adminSelectedSubject') : 'korean';
      const subject = (savedSubject || 'korean') as "korean" | "english";
      setSelectedSubject(subject);

      const { data, error } = await supabase
        .from("passages")
        .select("*")
        .eq("category", "기타")
        .eq("subject", subject)
        .order("year", { ascending: false })
        .order("created_at", { ascending: false });
      setLoading(false);
      if (error) {
        setLoadError(error.message);
        return;
      }
      setLoadError(null);
      setPassages(data || []);

      if (data && data.length > 0) {
        const years = Array.from(new Set(data.map((p: any) => p.year).filter(Boolean))) as number[];
        setExpandedYear(years.length ? Math.max(...years) : null);
      }
    };
    load();
  }, []);

  useEffect(() => {
    let filtered = [...passages];

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      filtered = filtered.filter((p) => {
        const titleMatch = p.title?.toLowerCase().includes(query) || false;
        const sourceMatch = p.source?.toLowerCase().includes(query) || false;
        return titleMatch || sourceMatch;
      });
    }

    if (selectedLiteraryType !== "all") {
      filtered = filtered.filter((p) => p.literary_type === selectedLiteraryType);
    }

    if (selectedSubCategory !== "all") {
      filtered = filtered.filter((p) => p.sub_category === selectedSubCategory);
    }

    // 교재 필터링
    if (selectedTextbook !== "all") {
      filtered = filtered.filter((p) => {
        const getTextbookInfo = (openingChapter: string | null) => {
          if (!openingChapter) return { textbook: "기타", chapter: null };
          const match = openingChapter.match(/^([^\(]+)\((\d+)\)$/);
          if (match) {
            return { textbook: match[1].trim(), chapter: parseInt(match[2]) };
          }
          return { textbook: "기타", chapter: null };
        };
        const { textbook } = getTextbookInfo(p.opening_chapter);
        return textbook === selectedTextbook;
      });
    }

    // 챕터 필터링
    if (selectedTextbook !== "all" && selectedTextbook !== "기타" && selectedChapter !== "all") {
      filtered = filtered.filter((p) => {
        const getTextbookInfo = (openingChapter: string | null) => {
          if (!openingChapter) return { textbook: "기타", chapter: null };
          const match = openingChapter.match(/^([^\(]+)\((\d+)\)$/);
          if (match) {
            return { textbook: match[1].trim(), chapter: parseInt(match[2]) };
          }
          return { textbook: "기타", chapter: null };
        };
        const { chapter } = getTextbookInfo(p.opening_chapter);
        return chapter === parseInt(selectedChapter);
      });
    }

    setFilteredPassages(filtered);
  }, [passages, selectedLiteraryType, selectedSubCategory, selectedTextbook, selectedChapter, searchQuery]);

  const visiblePassages = (selectedSubject === "korean" && selectedGrade !== null) || unassignedOnly
    ? filteredPassages.filter((passage) => workGrade(passage) === selectedGrade)
    : filteredPassages;
  const groupedPassages = visiblePassages.reduce((acc: any, passage: any) => {
    const year = passage.year || 0;

    if (!acc[year]) acc[year] = [];
    acc[year].push(passage);
    return acc;
  }, {});

  const years = Object.keys(groupedPassages)
    .map(Number)
    .sort((a, b) => b - a);

  const toggleYear = (year: number) => {
    setExpandedYear((current) => current === year ? null : year);
  };

  const nonLiteraryCategories = ["인문", "예술", "법", "경제", "과학", "기술", "복합", "국어", "독서"];
  const literaryCategories = ["현대시", "고전시가", "현대소설", "고전소설", "고전수필", "수필", "희곡"];

  const getSubCategoryOptions = () => {
    if (selectedLiteraryType === "비문학") {
      return nonLiteraryCategories;
    } else if (selectedLiteraryType === "문학") {
      return literaryCategories;
    }
    return [...nonLiteraryCategories, ...literaryCategories];
  };

  return (
    <div className="min-h-screen p-6 md:p-10" style={{ backgroundColor: '#F0EEEB' }}>
      <div className="max-w-7xl mx-auto">
        <div className="mb-8">
          <Link
            href={unassignedOnly ? "/admin/passages/other" : "/admin/passages"}
            className="inline-flex items-center mb-4 transition-colors"
            style={{ color: '#13181B' }}
            onMouseEnter={(e) => e.currentTarget.style.color = '#13181B'}
            onMouseLeave={(e) => e.currentTarget.style.color = '#13181B'}
          >
            <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            {unassignedOnly ? "기타 지문으로 돌아가기" : "지문 관리로 돌아가기"}
          </Link>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <img src="/bishop_black.svg" alt="Bishop" className="w-8 h-8 md:w-10 md:h-10" style={{ filter: 'brightness(0) saturate(100%)' }} />
              <h1 className="text-2xl md:text-3xl lg:text-4xl font-bold relative inline-block pb-2" style={{ color: '#13181B' }}>
              {heading}
                <span className="absolute bottom-0 left-0 right-0 h-1.5" style={{ background: 'linear-gradient(to right, #13181B 0%, #13181B 50%, transparent 100%)', borderRadius: '2px' }}></span>
            </h1>
            </div>
            <Link
              href={registrationUrl}
              className="inline-flex items-center gap-2 rounded-lg bg-[#13181B] px-4 py-2 text-sm font-semibold text-white hover:opacity-80"
            >
                <svg
                className="h-4 w-4"
                aria-hidden="true"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                작품 등록
            </Link>
          </div>
          {!unassignedOnly && (
            <Link href="/admin/passages/other?grade=unassigned" className="mt-3 inline-block text-sm underline">
              기존 학년 미지정 지문
            </Link>
          )}
          {loadError && <p role="alert" className="mt-3 text-sm text-red-700">목록을 불러오지 못했습니다. {loadError}</p>}
        </div>

        {selectedSubject === "korean" && !unassignedOnly && <WorkGradeFilter value={selectedGrade} onChange={setSelectedGrade} />}

        <div className="mb-6 space-y-4">
          <div className="relative group">
            <div className="relative rounded-xl p-4 shadow-sm" style={{ backgroundColor: '#FFFFFF' }}>
              <div className="flex items-center gap-3">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: '#13181B', opacity: 0.6 }}>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input
                  type="text"
                  placeholder="제목 또는 출처로 검색"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="flex-1 bg-transparent border-none outline-none text-lg"
                  style={{ color: '#13181B' }}
                />
                <style jsx>{`
                  input::placeholder {
                    color: #13181B;
                    opacity: 0.7;
                  }
                `}</style>
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery("")}
                    className="p-1 rounded-full transition-colors"
                    onMouseEnter={(e) => e.currentTarget.style.boxShadow = '0 4px 12px rgba(19, 24, 27, 0.15)'}
                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: '#13181B', opacity: 0.6 }}>
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="rounded-xl p-6 shadow-sm" style={{ backgroundColor: '#FFFFFF' }}>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-sm font-semibold mb-2" style={{ color: '#13181B' }}>문학/비문학</label>
                <select
                  value={selectedLiteraryType}
                  onChange={(e) => {
                    setSelectedLiteraryType(e.target.value);
                    setSelectedSubCategory("all");
                  }}
                  className="w-full rounded-xl px-4 py-2.5 text-sm transition-all shadow-sm border"
                  style={{ backgroundColor: '#FFFFFF', borderColor: '#CCD5DA', color: '#13181B' }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.boxShadow = '0 4px 12px rgba(19, 24, 27, 0.15)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.boxShadow = '0 1px 3px rgba(19, 24, 27, 0.1)';
                  }}
                  onFocus={(e) => {
                    e.currentTarget.style.boxShadow = '0 4px 12px rgba(19, 24, 27, 0.15)';
                    e.currentTarget.style.outline = 'none';
                  }}
                  onBlur={(e) => {
                    e.currentTarget.style.boxShadow = '0 1px 3px rgba(19, 24, 27, 0.1)';
                  }}
                >
                  <option value="all">전체</option>
                  <option value="비문학">비문학</option>
                  <option value="문학">문학</option>
                </select>
              </div>

              {/* 교재 필터 */}
              <div>
                <label className="block text-sm font-semibold mb-2" style={{ color: '#13181B' }}>교재</label>
                <select
                  value={selectedTextbook}
                  onChange={(e) => {
                    setSelectedTextbook(e.target.value);
                    setSelectedChapter("all");
                  }}
                  className="w-full rounded-xl px-4 py-2.5 text-sm transition-all shadow-sm border"
                  style={{ backgroundColor: '#FFFFFF', borderColor: '#CCD5DA', color: '#13181B' }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.boxShadow = '0 4px 12px rgba(19, 24, 27, 0.15)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.boxShadow = '0 1px 3px rgba(19, 24, 27, 0.1)';
                  }}
                  onFocus={(e) => {
                    e.currentTarget.style.boxShadow = '0 4px 12px rgba(19, 24, 27, 0.15)';
                    e.currentTarget.style.outline = 'none';
                  }}
                  onBlur={(e) => {
                    e.currentTarget.style.boxShadow = '0 1px 3px rgba(19, 24, 27, 0.1)';
                  }}
                >
                  <option value="all">전체</option>
                  <option value="Opening">Opening</option>
                  <option value="Look">Look</option>
                  <option value="B's hop">B's hop</option>
                  <option value="기타">기타</option>
                </select>
              </div>

              {/* 챕터 필터 */}
              {selectedTextbook !== "all" && selectedTextbook !== "기타" && (
                <div>
                  <label className="block text-sm font-semibold mb-2" style={{ color: '#13181B' }}>챕터</label>
                  <select
                    value={selectedChapter}
                    onChange={(e) => setSelectedChapter(e.target.value)}
                    className="w-full rounded-xl px-4 py-2.5 text-sm transition-all shadow-sm border"
                    style={{ backgroundColor: '#FFFFFF', borderColor: '#CCD5DA', color: '#13181B' }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.boxShadow = '0 4px 12px rgba(19, 24, 27, 0.15)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.boxShadow = '0 1px 3px rgba(19, 24, 27, 0.1)';
                    }}
                    onFocus={(e) => {
                      e.currentTarget.style.boxShadow = '0 4px 12px rgba(19, 24, 27, 0.15)';
                      e.currentTarget.style.outline = 'none';
                    }}
                    onBlur={(e) => {
                      e.currentTarget.style.boxShadow = '0 1px 3px rgba(19, 24, 27, 0.1)';
                    }}
                  >
                    <option value="all">전체</option>
                    <option value="0">0</option>
                    <option value="1">1</option>
                    <option value="2">2</option>
                    <option value="3">3</option>
                    <option value="4">4</option>
                    <option value="5">5</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-sm font-semibold mb-2" style={{ color: '#13181B' }}>세부 카테고리</label>
                <select
                  value={selectedSubCategory}
                  onChange={(e) => setSelectedSubCategory(e.target.value)}
                  className="w-full rounded-xl px-4 py-2.5 text-sm transition-all shadow-sm border-2"
                  style={{
                    backgroundColor: selectedLiteraryType === "all" ? '#CCD5DA' : '#FFFFFF',
                    borderColor: '#CCD5DA',
                    color: selectedLiteraryType === "all" ? '#13181B' : '#13181B',
                    opacity: selectedLiteraryType === "all" ? 0.5 : 1
                  }}
                  disabled={selectedLiteraryType === "all"}
                  onMouseEnter={(e) => {
                    if (selectedLiteraryType !== "all") {
                      e.currentTarget.style.borderColor = '#13181B';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (selectedLiteraryType !== "all") {
                      e.currentTarget.style.borderColor = '#CCD5DA';
                    }
                  }}
                  onFocus={(e) => {
                    if (selectedLiteraryType !== "all") {
                      e.currentTarget.style.borderColor = '#13181B';
                      e.currentTarget.style.outline = 'none';
                    }
                  }}
                  onBlur={(e) => {
                    if (selectedLiteraryType !== "all") {
                      e.currentTarget.style.borderColor = '#CCD5DA';
                    }
                  }}
                >
                  <option value="all">전체</option>
                  {getSubCategoryOptions().map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        <div className="mb-6">
          <div className="flex items-center justify-between">
            <div className="text-lg font-semibold" style={{ color: '#13181B' }}>
              총 <span style={{ color: '#13181B' }}>{visiblePassages.length}</span>개의 지문
            </div>
          </div>
        </div>

        <div className="space-y-6">
          {years.map((year) => {
            const yearPassages = groupedPassages[year];
            const isYearExpanded = expandedYear === year;

            return (
              <div key={year} className="rounded-xl shadow-sm overflow-hidden" style={{ backgroundColor: '#FFFFFF' }}>
                <button
                  onClick={() => toggleYear(year)}
                  className="w-full px-6 py-4 flex items-center justify-between transition-all rounded-t-xl"
                  style={{ backgroundColor: '#E8E9EA', color: '#13181B', borderBottom: '1px solid #CCD5DA' }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.boxShadow = '0 2px 8px rgba(19, 24, 27, 0.15)';
                    e.currentTarget.style.backgroundColor = '#D4D5D6';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.boxShadow = 'none';
                    e.currentTarget.style.backgroundColor = '#E8E9EA';
                  }}
                >
                  <div className="flex items-center gap-3">
                    <svg
                      className={`w-5 h-5 transition-transform duration-200 ${isYearExpanded ? 'rotate-90' : ''}`}
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                    <span className="text-xl font-bold">{year}년</span>
                    <span className="text-sm opacity-90">
                      ({yearPassages.length}개)
                    </span>
                  </div>
                </button>

                {isYearExpanded && (
                  <div className="p-4" style={{ backgroundColor: '#FFFFFF', borderTop: '1px solid #F0EEEB' }}>
                    <GradeMonthList passages={yearPassages}>
                      {(p: any) => (
                        <Link
                          key={p.id}
                          href={`/admin/passages/${p.id}`}
                          className="group relative rounded-xl p-5 transition-all duration-300 transform hover:-translate-y-1 overflow-hidden shadow-sm"
                          style={{ backgroundColor: '#FFFFFF' }}
                                    onMouseEnter={(e) => {
                                      e.currentTarget.style.boxShadow = '0 4px 12px rgba(19, 24, 27, 0.15)';
                                    }}
                                    onMouseLeave={(e) => {
                                      e.currentTarget.style.boxShadow = '0 1px 3px rgba(19, 24, 27, 0.1)';
                                    }}
                        >
                          <div className="relative z-10">
                            <h2 className="text-lg font-bold mb-3 transition-colors line-clamp-2" style={{ color: '#13181B' }}>
                              {p.title || "(제목 없음)"}
                            </h2>

                            <div className="flex flex-wrap items-center gap-2 mb-3">
                              {selectedSubject !== "english" && p.literary_type && (
                                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium" style={{ backgroundColor: '#CCD5DA', color: '#13181B' }}>
                                  {p.literary_type}
                                </span>
                              )}
                              {selectedSubject !== "english" && p.sub_category && (
                                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium" style={{ backgroundColor: '#E8E9EA', color: '#13181B' }}>
                                  {p.sub_category.split(",").join(", ")}
                                </span>
                              )}
                              {p.difficulty && (
                                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium" style={{ backgroundColor: '#FFBF65', color: '#13181B' }}>
                                  {p.difficulty}
                                </span>
                              )}
                            </div>

                            <div className="space-y-1.5 text-xs">
                              {p.source && (
                                <div className="flex items-start gap-2">
                                  <svg className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: '#13181B', opacity: 0.8 }}>
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                  </svg>
                                  <span className="line-clamp-1" style={{ color: '#13181B' }}>{p.source}</span>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity duration-300 transform group-hover:translate-x-1">
                              <svg
                                        className="w-4 h-4 drop-shadow-md"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                              style={{ color: '#13181B' }}
                            >
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5l7 7-7 7" />
                            </svg>
                          </div>
                        </Link>
                      )}
                    </GradeMonthList>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {loading && <p role="status" className="py-10 text-center text-sm">작품 목록을 불러오는 중입니다.</p>}
        {!loading && !loadError && visiblePassages.length === 0 && (
          <div className="text-center py-20">
            <div className="inline-block p-8 rounded-xl shadow-sm" style={{ backgroundColor: '#FFFFFF' }}>
              <svg className="w-16 h-16 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: '#13181B', opacity: 0.6 }}>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <p className="text-lg font-semibold mb-2" style={{ color: '#13181B' }}>조건에 맞는 지문이 없습니다</p>
              <p className="text-sm mb-6" style={{ color: '#13181B', opacity: 0.8 }}>검색어나 필터를 변경해보세요</p>
              <Link
                href={registrationUrl}
                aria-label="작품 등록"
                className="inline-flex items-center transition-all duration-200"
              >
                <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: '#13181B' }}>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
