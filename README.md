# 온들마을 생태 아카이브 — 직접 개발 버전

Next.js + Supabase + OpenStreetMap으로 만드는 학급 전용 생태지도입니다.

## 현재 구현된 화면/기능
- 한국어 반응형 홈, 생태지도, 생물도감, 마을이야기, 교사관리
- 학급 코드 + 학생 별칭 입장 (Supabase 익명 인증 + Edge Function)
- OpenStreetMap 지도 및 기록 마커
- 생태 기록 등록, 사진/영상/음성 파일 업로드
- 학생 기록은 승인 대기 상태로 저장
- 교사 승인/반려 및 반려 사유
- 비공개 Storage 기반 서명 URL 재생

## 1. 준비물
- Node.js 20 이상
- Supabase 계정
- GitHub 계정 (선택, 코드 백업/배포용)
- Vercel 계정 (무료 배포 사용량 범위)

## 2. Supabase 설정
1. Supabase에서 새 프로젝트를 만듭니다. 생성 전 현재 요금 및 무료 사용량을 확인하세요.
2. Authentication > Providers에서 **Anonymous Sign-ins**를 활성화합니다.
3. SQL Editor에서 `supabase/migrations/001_init.sql`을 실행합니다.
4. Storage에서 `ecology-media`라는 **Private** bucket을 생성합니다.
5. Edge Functions에 `join-class`를 배포합니다.
6. Edge Function의 secrets에 Supabase URL, anon key, service role key를 설정합니다. service role key는 브라우저에 절대 넣지 않습니다.

## 3. 학급 및 코드 만들기
학급 코드를 예를 들어 `ONDEUL6`으로 정했다면 아래 SQL로 해시를 생성해 넣을 수 있습니다. SHA-256 해시는 아래 JS 콘솔 코드로 만들거나 Edge Function과 같은 알고리즘을 사용하세요.

```sql
insert into public.classes(name, join_code_hash, map_center_lat, map_center_lng)
values ('온들마을 6학년', '<ONDEUL6의 SHA-256 hex>', null, null);
```

아래 Node 명령으로 해시를 만들 수 있습니다.
```bash
node -e "require('crypto').createHash('sha256').update('ONDEUL6').digest('hex').then(console.log)"
```
위 명령은 잘못된 예시입니다. 아래 명령을 사용하세요.
```bash
node -e "console.log(require('crypto').createHash('sha256').update('ONDEUL6').digest('hex'))"
```

## 4. 교사 계정
교사는 학생용 학급 코드 가입 기능으로 생성하지 않습니다. 담당 교사가 별도 인증 계정을 만든 뒤, 신뢰할 수 있는 관리자 경로에서 해당 auth user의 `profiles` 행을 role='teacher'로 프로비저닝해야 합니다. service role key를 SQL/브라우저에 노출하지 마세요. 현재 화면의 교사 관리 메뉴는 profile.role이 teacher일 때만 보입니다.

## 5. 지도 위치
학급 설정에서 `map_center_lat`, `map_center_lng`를 실제 마을 중심 좌표로 입력하면 지도가 열립니다. 현재 값이 null이면 임의 장소를 실제 마을로 오인하지 않도록 빈 안내 화면을 표시합니다.

## 6. 로컬 실행
```bash
npm install
cp .env.example .env.local
# .env.local에 Supabase URL과 anon key 입력
npm run dev
```
브라우저에서 http://localhost:3000

## 7. 배포
GitHub에 코드를 올리고 Vercel에서 저장소를 Import합니다. Environment Variables에 Supabase URL과 anon key만 설정합니다. service role key는 Vercel의 서버 전용/Edge Function secrets 외에는 노출하지 않습니다.

## 중요 — 학교에서 운영하기 전 반드시 보완/검증할 사항
- 학생들이 실제로 가입하기 전에 교사 계정 프로비저닝과 RLS를 별도 테스트합니다.
- 이 초기 버전의 교사 계정 연결은 관리자 설정이 필요하며 교사용 초대 UI는 아직 포함되지 않았습니다.
- Storage 정책과 미디어 조회 권한을 학생/교사 계정으로 테스트합니다.
- 현재 폼은 외부 영상 URL 등록을 아직 지원하지 않습니다. 업로드 기반 V1이며 YouTube 등 외부 링크는 다음 단계에서 구현합니다.
- 지도 마커 클릭, 학생 등록, 파일 업로드, 교사 승인 등 전체 흐름을 실제 Supabase 프로젝트에서 테스트한 뒤 학급에 배포합니다.
- 학생/주민의 얼굴과 목소리가 포함된 자료는 학교의 개인정보 처리 및 촬영·공개 동의 절차를 확인합니다.
- 개인 주거지 등 민감한 위치는 공개 지도에 표시하지 않습니다.
- 무료 요금제의 용량/대역폭/비활성 프로젝트 제한은 바뀔 수 있으므로 배포 시점의 공식 요금표를 확인합니다.

## 개발 현황
이 저장소는 연결 가능한 소스 코드 초안이며, Supabase 프로젝트 생성·환경변수 설정·실제 기기 테스트·배포는 아직 수행되지 않았습니다.
