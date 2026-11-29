import { NavLink } from 'react-router-dom';

/** 확인 대기함의 두 탭. 처리 이력은 예전 주소(/history)를 그대로 쓴다. */
export function InboxTabs() {
  const style = ({ isActive }) => `border-b-2 px-1 pb-2 text-sm font-semibold ${
    isActive ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`;
  return (
    <nav aria-label="확인 대기함 탭" className="mb-5 flex gap-6 border-b border-slate-200 text-left">
      <NavLink to="/meeting-notes/inbox" className={style}>확인할 것</NavLink>
      <NavLink to="/history" className={style}>메일 처리 이력</NavLink>
    </nav>
  );
}
