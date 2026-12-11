"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useRef } from "react";
import { supabase } from "@/lib/supabase";
import AdminNotificationBar from "@/components/AdminNotificationBar";


export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [isTeacher, setIsTeacher] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedSubject, setSelectedSubject] = useState<"korean" | "english">("korean");
  const [showSubjectDropdown, setShowSubjectDropdown] = useState(false);
  const subjectDropdownRef = useRef<HTMLDivElement>(null);

  // 세션에서 선택한 과목 불러오기
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedSubject = sessionStorage.getItem('adminSelectedSubject') as "korean" | "english" | null;
      if (savedSubject) {
        setSelectedSubject(savedSubject);
      }
    }
  }, []);

  // 외부 클릭 시 드롭다운 닫기
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (subjectDropdownRef.current && !subjectDropdownRef.current.contains(event.target as Node)) {
        setShowSubjectDropdown(false);
      }
    };

    if (showSubjectDropdown) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showSubjectDropdown]);

  // 과목 변경 핸들러
  const handleSubjectChange = (subject: "korean" | "english") => {
    setSelectedSubject(subject);
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('adminSelectedSubject', subject);
      // 페이지 새로고침하여 필터링 적용
      // 학생 관리 페이지는 새로고침하지 않고 상태만 업데이트
      if (pathname === '/admin') {
        // 학생 관리 페이지는 이벤트를 통해 업데이트
        window.dispatchEvent(new CustomEvent('subjectChanged', { detail: { subject } }));
      } else {
        window.location.reload();
      }
    }
  };

  useEffect(() => {
    let active = true;
    const checkRole = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!active) return;
      if (!user) {
        setIsTeacher(false);
        router.replace("/login");
        return;
      }

      const { data: currentUser } = await supabase
        .from("users")
        .select("role, approved")
        .eq("id", user.id)
        .single();

      if (!active) return;
      if (currentUser?.role !== "teacher" || !currentUser.approved) {
        setIsTeacher(false);
        router.replace("/login");
        return;
      }

      setIsTeacher(true);
      setLoading(false);
    };

    void checkRole();
    window.addEventListener("focus", checkRole);
    return () => { active = false; window.removeEventListener("focus", checkRole); };
  }, [router, pathname]);

  if (loading || !isTeacher) {
    return (
      <div className="flex items-center justify-center h-screen" style={{ backgroundColor: '#F0EEEB' }}>
        <div className="text-center">
          <div className="mx-auto mb-4" style={{ 
            animation: 'spin 2s linear infinite, pulse 2s ease-in-out infinite',
            width: '80px',
            height: '80px'
          }}>
            <img 
              src="/bishop-logo.png" 
              alt="Loading" 
              className="w-full h-full"
              style={{ filter: 'grayscale(100%) brightness(0.8)' }}
            />
          </div>
          <p style={{ color: '#13181B' }}>권한 확인 중...</p>
          <style jsx>{`
            @keyframes spin {
              from { transform: rotate(0deg); }
              to { transform: rotate(360deg); }
            }
            @keyframes pulse {
              0%, 100% { opacity: 1; }
              50% { opacity: 0.6; }
            }
          `}</style>
        </div>
      </div>
    );
  }

  const menuItems: Array<{ href: string; label: string; icon: { black: string; white: string }; description: string; color?: string }> = [
    { href: "/admin", label: "학생 관리", icon: { black: "/pawn_black.svg", white: "/pawn_white.svg" }, description: "학생 승인 및 관리", color: '#13181B' },
    { href: "/admin/assistants", label: "조교 권한 관리", icon: { black: "/queen_black.svg", white: "/queen_white.svg" }, description: "조교 계정 지정 및 해제" },
    { href: "/admin/passages", label: selectedSubject === "korean" ? "국어 지문" : "영어 지문", icon: { black: "/pawn_black.svg", white: "/pawn_white.svg" }, description: selectedSubject === "korean" ? "수능 국어 지문 관리" : "수능 영어 지문 관리" },
    ...(selectedSubject === "english" ? [{ href: "/admin/materials", label: "자료실", icon: { black: "/pawn_black.svg", white: "/pawn_white.svg" }, description: "영어 단어장/문장" }] : []),
    { href: "/admin/my-checkpoints", label: "내 체크포인트", icon: { black: "/pawn_black.svg", white: "/pawn_white.svg" }, description: "내가 작성한 체크포인트" },
    { href: "/admin/daily-homework", label: "일별 숙제 체크", icon: { black: "/pawn_black.svg", white: "/pawn_white.svg" }, description: "학생별 일별 숙제 확인" },
    { href: "/admin/schedule", label: "Daily 숙제 관리", icon: { black: "/pawn_black.svg", white: "/pawn_white.svg" }, description: "학생들에게 내줄 공통 일별 숙제" },
    ...(selectedSubject === "english" ? [{ href: "/admin/daily-test-grading", label: "Daily 시험 채점", icon: { black: "/pawn_black.svg", white: "/pawn_white.svg" }, description: "구문/지문 해석 시험 채점" }] : []),
    { href: "/admin/questions", label: "질문 게시판", icon: { black: "/pawn_black.svg", white: "/pawn_white.svg" }, description: selectedSubject === "korean" ? "국어 질문 답변" : "영어 질문 답변" },
    { href: "/admin/announcements", label: "공지사항", icon: { black: "/pawn_black.svg", white: "/pawn_white.svg" }, description: "공지사항 작성 및 관리" },
  ];

  const isActive = (href: string) => {
    if (!pathname) return false;
    
    // 정확히 일치하는 경우
    if (pathname === href) return true;
    
    // 특수 케이스: /admin/passages는 정확히 일치하거나 하위 경로 중 특정 경로가 아닐 때만 활성화
    if (href === "/admin/passages") {
      return pathname === "/admin/passages" || 
             (pathname.startsWith("/admin/passages/") && 
              !pathname.startsWith("/admin/passages/all") &&
              !pathname.startsWith("/admin/passages/new") &&
              !pathname.startsWith("/admin/passages/ebs") &&
              !pathname.startsWith("/admin/passages/gichul") &&
              !pathname.startsWith("/admin/passages/leet") &&
              !pathname.startsWith("/admin/passages/other"));
    }
    
    // /admin/my-checkpoints는 정확히 일치할 때만
    if (href === "/admin/my-checkpoints") {
      return pathname === "/admin/my-checkpoints";
    }
    
    // /admin/daily-homework는 정확히 일치할 때만
    if (href === "/admin/daily-homework") {
      return pathname === "/admin/daily-homework";
    }
    
    // /admin/materials는 정확히 일치하거나 하위 경로
    if (href === "/admin/materials") {
      return pathname === "/admin/materials" || pathname.startsWith("/admin/materials/");
    }
    // /admin/daily-test-grading는 정확히 일치
    if (href === "/admin/daily-test-grading") {
      return pathname === "/admin/daily-test-grading";
    }
    
    // /admin은 정확히 일치할 때만
    if (href === "/admin") {
      return pathname === "/admin";
    }
    
    // 나머지는 startsWith로 체크
    return pathname.startsWith(href);
  };

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: '#F0EEEB' }}>
      {/* 모바일 헤더 */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-50 shadow-sm" style={{ backgroundColor: '#F0EEEB', color: '#13181B' }}>
        <div className="flex items-center justify-between p-4">
          <div className="flex items-center gap-3">
            <img 
              src="/checkmate-white.png" 
              alt="BAEK MATE" 
              className="h-10 w-auto"
              onError={(e) => {
                const target = e.target as HTMLImageElement;
                target.style.display = 'none';
                const parent = target.parentElement;
                if (parent) {
                  parent.innerHTML = '<div class="w-10 h-10 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center shadow-lg"><span class="text-xl font-bold">백</span></div>';
                }
              }}
            />
            <div className="flex flex-row items-center gap-1">
              <div className="text-xs font-bold" style={{ color: '#13181B' }}>BAEK MATE</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <AdminNotificationBar isMobile={true} />
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 rounded-lg shadow-sm transition-all"
              style={{ backgroundColor: '#F0EEEB' }}
              onMouseEnter={(e) => {
                e.currentTarget.style.boxShadow = '0 2px 6px rgba(19, 24, 27, 0.15)';
                e.currentTarget.style.backgroundColor = '#CCD5DA';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.boxShadow = '0 1px 3px rgba(19, 24, 27, 0.1)';
                e.currentTarget.style.backgroundColor = '#F0EEEB';
              }}
            aria-label="메뉴 열기"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              {mobileMenuOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>
          </div>
        </div>
      </div>

      {/* 모바일 메뉴 오버레이 */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 z-[55]"
          style={{ backgroundColor: 'rgba(19, 24, 27, 0.5)' }}
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* 사이드바 */}
      <aside className={`fixed inset-y-0 left-0 z-[60] w-72 flex flex-col transform transition-transform duration-300 ease-in-out shadow-lg ${
        mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
      }`} style={{ backgroundColor: '#F0EEEB', boxShadow: '2px 0 12px rgba(19, 24, 27, 0.1)' }}>
        <div className="rounded-b-xl shadow-sm" style={{ backgroundColor: selectedSubject === "korean" ? '#13181B' : '#FFFFFF' }}>
          <div className="flex flex-col items-center gap-2 p-6">
            <div className="flex items-center justify-center gap-3 w-full">
              <div className="text-sm font-bold" style={{ color: selectedSubject === "korean" ? '#F0EEEB' : '#13181B' }}>CHECK</div>
              <img 
                src={selectedSubject === "korean" ? "/bishop-logo.png" : "/bishop-logo-black.png"} 
                alt="Bishop" 
                className="h-20 w-auto"
              />
              <div className="text-sm font-bold" style={{ color: selectedSubject === "korean" ? '#F0EEEB' : '#13181B' }}>MATE</div>
            </div>
            <p className="text-xs text-center" style={{ color: selectedSubject === "korean" ? '#F0EEEB' : '#13181B', opacity: 0.9 }}>
              백지훈 {selectedSubject === "korean" ? "국어" : "영어"}
            </p>
          </div>
        </div>

        <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
          {menuItems.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className={`group relative flex items-center gap-3 px-4 py-3 rounded-xl shadow-sm transition-all duration-200 min-h-[72px] ${
                  active
                    ? ""
                    : "hover:shadow-md"
                }`}
                style={active ? {
                  backgroundColor: item.color || '#13181B',
                  color: '#F0EEEB',
                  boxShadow: '0 2px 8px rgba(19, 24, 27, 0.2)'
                } : {
                  backgroundColor: '#F0EEEB',
                  color: '#13181B',
                  boxShadow: '0 1px 3px rgba(19, 24, 27, 0.1)'
                }}
                onMouseEnter={(e) => {
                  if (!active) {
                    e.currentTarget.style.boxShadow = '0 4px 12px rgba(19, 24, 27, 0.15)';
                  }
                }}
                onMouseLeave={(e) => {
                  if (!active) {
                    e.currentTarget.style.boxShadow = '0 1px 3px rgba(19, 24, 27, 0.1)';
                  }
                }}
              >
                <div className="w-10 h-10 rounded-lg flex items-center justify-center transition-all shadow-sm"
                     style={active ? {
                       backgroundColor: '#F0EEEB',
                       boxShadow: '0 1px 3px rgba(240, 238, 235, 0.3)'
                     } : {
                       backgroundColor: '#F0EEEB',
                       boxShadow: '0 1px 2px rgba(19, 24, 27, 0.1)'
                     }}>
                  {'black' in item.icon && 'white' in item.icon ? (
                    <img 
                      src={active ? (item.icon as { black: string; white: string }).white : (item.icon as { black: string; white: string }).black} 
                      alt={item.label}
                      className="w-6 h-6"
                    />
                  ) : (
                    <span className="text-xl">{String(item.icon)}</span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-sm" style={{ color: active ? '#F0EEEB' : '#13181B' }}>
                    {item.label}
                  </div>
                  <div className="text-xs mt-0.5" style={{ color: active ? '#F0EEEB' : '#13181B', opacity: active ? 1 : 0.8 }}>
                    {item.description}
                  </div>
                </div>
                {active && (
                  <div className="absolute right-2 w-1.5 h-1.5 rounded-full" style={{ backgroundColor: '#13181B' }}></div>
                )}
                {!active && (
                  <svg 
                    className="w-4 h-4 opacity-0 group-hover:opacity-100 transition-opacity absolute right-2" 
                    fill="none" 
                    stroke="currentColor" 
                    viewBox="0 0 24 24"
                    style={{ color: '#13181B' }}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="p-6 space-y-4">
          {/* 과목 선택 (N 로고 클릭 시 나타남) */}
          <div className="relative" ref={subjectDropdownRef}>
            <div 
              className="flex items-center gap-2 text-xs cursor-pointer transition-all rounded-lg p-2"
              style={{ color: '#13181B', opacity: 0.8 }}
              onClick={() => setShowSubjectDropdown(!showSubjectDropdown)}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#CCD5DA';
                e.currentTarget.style.opacity = '1';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'transparent';
                e.currentTarget.style.opacity = '0.8';
              }}
            >
              <div className="w-8 h-8 rounded-lg flex items-center justify-center shadow-sm" style={{ backgroundColor: '#F0EEEB' }}>
                <span className="text-sm font-bold" style={{ color: '#13181B' }}>N</span>
              </div>
              <div className="flex-1">
                <div className="font-medium" style={{ color: '#13181B' }}>
                  수능 {selectedSubject === "korean" ? "국어" : "영어"}
                </div>
                <div style={{ color: '#13181B', opacity: 0.8 }}>관리 시스템</div>
              </div>
              <svg 
                className={`w-4 h-4 transition-transform ${showSubjectDropdown ? 'rotate-180' : ''}`}
                fill="none" 
                stroke="currentColor" 
                viewBox="0 0 24 24"
                style={{ color: '#13181B' }}
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </div>
            
            {/* 드롭다운 메뉴 */}
            {showSubjectDropdown && (
              <div 
                className="mt-2 rounded-lg shadow-xl border-2 overflow-hidden"
                style={{ 
                  backgroundColor: '#FFFFFF', 
                  borderColor: '#CCD5DA',
                  position: 'absolute',
                  bottom: '100%',
                  left: 0,
                  right: 0,
                  zIndex: 1000,
                  marginBottom: '8px'
                }}
              >
                <button
                  onClick={() => {
                    handleSubjectChange("korean");
                    setShowSubjectDropdown(false);
                  }}
                  className={`w-full px-4 py-2.5 text-sm font-semibold text-left transition-all ${
                    selectedSubject === "korean" ? "" : ""
                  }`}
                  style={selectedSubject === "korean" ? {
                    backgroundColor: '#13181B',
                    color: '#F0EEEB'
                  } : {
                    backgroundColor: '#FFFFFF',
                    color: '#13181B'
                  }}
                  onMouseEnter={(e) => {
                    if (selectedSubject !== "korean") {
                      e.currentTarget.style.backgroundColor = '#CCD5DA';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (selectedSubject !== "korean") {
                      e.currentTarget.style.backgroundColor = '#FFFFFF';
                    }
                  }}
                >
                  국어
                </button>
                <button
                  onClick={() => {
                    handleSubjectChange("english");
                    setShowSubjectDropdown(false);
                  }}
                  className={`w-full px-4 py-2.5 text-sm font-semibold text-left transition-all border-t ${
                    selectedSubject === "english" ? "" : ""
                  }`}
                  style={selectedSubject === "english" ? {
                    backgroundColor: '#13181B',
                    color: '#F0EEEB',
                    borderColor: '#13181B'
                  } : {
                    backgroundColor: '#FFFFFF',
                    color: '#13181B',
                    borderColor: '#CCD5DA'
                  }}
                  onMouseEnter={(e) => {
                    if (selectedSubject !== "english") {
                      e.currentTarget.style.backgroundColor = '#CCD5DA';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (selectedSubject !== "english") {
                      e.currentTarget.style.backgroundColor = '#FFFFFF';
                    }
                  }}
                >
                  영어
                </button>
              </div>
            )}
          </div>
          
          <button
            onClick={async () => {
              // 모든 쿠키 삭제
              if (typeof document !== "undefined") {
                document.cookie.split(";").forEach((c) => {
                  const eqPos = c.indexOf("=");
                  const name = eqPos > -1 ? c.substr(0, eqPos).trim() : c.trim();
                  document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`;
                });
              }
              
              // localStorage, sessionStorage 클리어
              if (typeof window !== "undefined") {
                localStorage.clear();
                sessionStorage.clear();
              }
              
              // Supabase 로그아웃
              await supabase.auth.signOut();
              
              // 로그인 페이지로 이동
              router.push("/login");
            }}
            className="w-full px-4 py-3 rounded-xl font-semibold transition-all duration-200 flex items-center justify-center gap-2 shadow-sm"
            style={{ backgroundColor: '#13181B', color: '#F0EEEB', boxShadow: '0 2px 6px rgba(19, 24, 27, 0.2)' }}
            onMouseEnter={(e) => {
              e.currentTarget.style.boxShadow = '0 4px 12px rgba(19, 24, 27, 0.3)';
              e.currentTarget.style.backgroundColor = '#13181B';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.boxShadow = '0 2px 6px rgba(19, 24, 27, 0.2)';
              e.currentTarget.style.backgroundColor = '#13181B';
            }}
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
            로그아웃
          </button>
        </div>
      </aside>

      {/* 메인 컨텐츠 */}
      <main className="flex-1 pt-16 lg:pt-0 lg:ml-72 relative" style={{ backgroundColor: '#F0EEEB' }}>
        <div className="hidden lg:block">
          <AdminNotificationBar isMobile={false} />
        </div>
        
        {children}
      </main>
    </div>
  );
}
