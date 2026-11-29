import { useState } from 'react';
import { PeoplePage } from './PeoplePage.jsx';
import { peoplePreviewApi } from './peoplePreview.js';

// 공용 DashboardLayout 안에 끼우는 사람 화면. 별도 메뉴를 중복 렌더하지 않는다.
export function PeopleScreen() {
  const [preview, setPreview] = useState(false);
  // 화면 구성을 보여 줄 때만 쓰는 가상 예시: 주소에 ?example=1을 붙이면 전환 버튼이 나온다
  const [example] = useState(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('example'));
  return <PeoplePage key={preview ? 'preview' : 'live'} apiClient={preview ? peoplePreviewApi : undefined}
    preview={preview} onPreviewToggle={example ? () => setPreview(value => !value) : undefined} />;
}
