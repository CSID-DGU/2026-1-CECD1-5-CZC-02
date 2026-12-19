import { useNavigate } from 'react-router-dom';
import { PasswordForm } from './PasswordForm';

/** 관리자가 준 임시 비밀번호로 로그인하면 여기서 새 비밀번호를 정해야 다른 화면을 쓸 수 있다. */
export function PasswordChangePage() {
  const navigate = useNavigate();

  const logout = () => {
    localStorage.removeItem('accessToken');
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-[#F6F8FC] to-[#EEF2F9] p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-left shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">새 비밀번호를 정해 주세요</h1>
        <p className="mb-6 mt-2 text-sm text-slate-500">지금은 관리자가 만든 임시 비밀번호로 로그인한 상태예요. 비밀번호를 바꾸면 바로 시작할 수 있어요.</p>
        <PasswordForm currentLabel="임시 비밀번호" onChanged={() => navigate('/today', { replace: true })} />
        <button type="button" onClick={logout} className="mt-6 text-xs text-slate-500 hover:underline">로그아웃</button>
      </div>
    </div>
  );
}
