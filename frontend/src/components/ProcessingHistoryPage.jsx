import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { RefreshCcw, Sparkles } from 'lucide-react';
import { getSources, getUnansweredSources } from '../api/sources';
import { getAnalysesBySource } from '../api/analyses';
import { getSalesmapRecordsByAnalysis } from '../api/salesmapRecords';
import { getApiErrorMessage } from '../api/errors';
import { InboxTabs } from './InboxTabs';

function formatEmpty(value) {
  return value === null || value === undefined || value === '' || value === '-' ? '해당 없음' : value;
}

function formatDateTime(value) {
  if (!value) {
    return '해당 없음';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString('ko-KR', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatActionType(actionType) {
  const labels = {
    CREATE: '일정 생성',
    UPDATE: '일정 변경',
    CANCEL: '일정 취소',
    CONFIRM: '일정 확인',
    UNKNOWN: '확인 필요',
  };

  return labels[actionType] || '확인 필요';
}

function getActionClass(actionType) {
  const classes = {
    CREATE: 'bg-blue-50 text-blue-700 border-blue-200',
    UPDATE: 'bg-purple-50 text-purple-700 border-purple-200',
    CANCEL: 'bg-red-50 text-red-700 border-red-200',
    CONFIRM: 'bg-green-50 text-green-700 border-green-200',
    UNKNOWN: 'bg-gray-50 text-gray-700 border-gray-200',
  };

  return classes[actionType] || classes.UNKNOWN;
}

// 영업/비영업 1차 분류 (처리 유형보다 먼저 갈리는 상위 구분)
function getBusinessLabel(businessType) {
  switch (businessType) {
    case 'SALES_ACTIVITY':
      return { label: '영업', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    case 'NON_BUSINESS':
      return { label: '비영업', className: 'bg-slate-100 text-slate-500 border-slate-200' };
    default:
      return { label: '확인 필요', className: 'bg-yellow-50 text-yellow-700 border-yellow-200' };
  }
}

function isSalesActivity(item) {
  return item.analysis?.businessType === 'SALES_ACTIVITY';
}

function formatProcessingStatus(item) {
  if (item.latestRecord?.status === 'REGISTERED') {
    if (item.actionType === 'CANCEL') {
      return '삭제됨';
    }
    return '등록됨';
  }

  if (item.analysis?.status === 'REJECTED') {
    return '거절됨';
  }

  if (item.analysis?.businessType === 'NON_BUSINESS') {
    return '등록 안 함';
  }

  if (item.analysisId) {
    return '승인 대기';
  }

  return '분석 전';
}

function getStatusClass(status) {
  const classes = {
    등록됨: 'bg-green-50 text-green-700 border-green-200',
    삭제됨: 'bg-red-50 text-red-700 border-red-200',
    거절됨: 'bg-slate-100 text-slate-600 border-slate-200',
    '등록 안 함': 'bg-slate-100 text-slate-500 border-slate-200',
    '승인 대기': 'bg-yellow-50 text-yellow-700 border-yellow-200',
    '분석 전': 'bg-gray-50 text-gray-600 border-gray-200',
  };

  return classes[status] || classes['분석 전'];
}

function isPriorityItem(item) {
  return (
    item.analysis?.status === 'ANALYZED'
    && ['UPDATE', 'CANCEL'].includes(item.actionType)
  );
}

export function ProcessingHistoryPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const filter = new URLSearchParams(location.search).get('filter');
  const isPriorityFilter = filter === 'priority';
  const isUnansweredFilter = filter === 'unanswered';
  const [items, setItems] = useState([]);
  const [unanswered, setUnanswered] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const loadHistory = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage('');

    getUnansweredSources()
      .then(setUnanswered)
      .catch((error) => console.error('Failed to load unanswered mails:', error));

    try {
      const sources = await getSources({ size: 100 });
      // 처리 이력은 "받은 메일의 처리 현황"이다. 내가 보낸 답장(SENT)은 분석 대상이 아니고,
      // 같은 스레드의 분석을 물려받아 받은 메일처럼 보이므로 제외한다.
      const receivedSources = sources.filter((source) => source.direction !== 'SENT');
      const rows = await Promise.all(
        receivedSources.map(async (source) => {
          try {
            const analyses = await getAnalysesBySource(source.sourceId);
            const latestAnalysis = Array.isArray(analyses) && analyses.length > 0
              ? [...analyses].sort((left, right) => (right.analysisId || 0) - (left.analysisId || 0))[0]
              : null;

            const records = latestAnalysis
              ? await getSalesmapRecordsByAnalysis(latestAnalysis.analysisId)
              : [];
            const latestRecord = Array.isArray(records) && records.length > 0
              ? [...records].sort((left, right) => (right.salesmapRecordId || 0) - (left.salesmapRecordId || 0))[0]
              : null;

            return {
              source,
              analysis: latestAnalysis,
              latestRecord,
              analysisId: latestAnalysis?.analysisId,
              actionType: latestAnalysis?.actionType || 'UNKNOWN',
              processedAt: latestRecord?.registeredAt || latestAnalysis?.updatedAt || latestAnalysis?.createdAt || source.updatedAt || source.createdAt,
            };
          } catch (error) {
            console.error('Failed to build history row:', { sourceId: source.sourceId, error });
            return {
              source,
              analysis: null,
              latestRecord: null,
              analysisId: null,
              actionType: 'UNKNOWN',
              processedAt: source.updatedAt || source.createdAt,
              rowError: getApiErrorMessage(error),
            };
          }
        })
      );

      setItems(rows);
    } catch (error) {
      console.error('Failed to load processing history:', error);
      setErrorMessage(getApiErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const counts = useMemo(() => {
    return items.reduce((acc, item) => {
      const status = formatProcessingStatus(item);
      acc[status] = (acc[status] || 0) + 1;
      return acc;
    }, {});
  }, [items]);
  const priorityItems = useMemo(() => items.filter(isPriorityItem), [items]);
  const visibleItems = isPriorityFilter ? priorityItems : items;

  return (
    <div className="h-full overflow-auto p-6 bg-gradient-to-b from-[#F6F8FC] to-[#EEF2F9]">
      <div className="max-w-6xl mx-auto space-y-5">
        <InboxTabs />
        <div className="relative overflow-hidden rounded-2xl border border-white/60 bg-white/80 shadow-[0_10px_40px_-18px_rgba(37,99,235,0.35)] backdrop-blur p-6">
          <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-gradient-to-br from-blue-400/20 to-violet-400/10 blur-2xl" />
          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <div className="text-left">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600">
                <Sparkles className="w-3.5 h-3.5" /> 처리 현황
              </p>
              <h2
                className="mt-1 text-[26px] leading-tight tracking-tight text-slate-900"
                style={{ fontFamily: 'var(--display)', fontWeight: 700 }}
              >
                처리 이력
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-slate-500">
                {isPriorityFilter
                  ? '일정 변경·취소처럼 먼저 확인해야 하는 메일만 모아 보여줍니다.'
                  : '수집된 메일이 AI 분석과 Salesmap 반영까지 어떤 상태인지 확인합니다.'}
              </p>
            </div>
            <button
              type="button"
              onClick={loadHistory}
              disabled={isLoading}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:border-blue-300 hover:text-blue-600 disabled:opacity-60"
            >
              <RefreshCcw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
              새로고침
            </button>
          </div>

          <div className="relative grid grid-cols-4 gap-3 mt-5">
            {['승인 대기', '등록됨', '삭제됨', '분석 전'].map((status) => (
              <div key={status} className="rounded-xl border border-slate-100 bg-white/70 px-4 py-3 text-left">
                <p className="text-xs font-medium text-slate-400">{status}</p>
                <p className="mt-1 text-xl font-bold text-slate-800" style={{ fontFamily: 'var(--display)' }}>{counts[status] || 0}</p>
              </div>
            ))}
          </div>

          <div className="relative mt-4 flex flex-wrap gap-2">
            {[
              { key: null, label: '전체', path: '/history' },
              { key: 'priority', label: `우선 확인 ${priorityItems.length}`, path: '/history?filter=priority' },
              { key: 'unanswered', label: `미답장 ${unanswered.length}`, path: '/history?filter=unanswered' },
            ].map((option) => (
              <button
                key={option.label}
                type="button"
                onClick={() => navigate(option.path)}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                  filter === option.key
                    ? 'border-blue-500 bg-blue-500 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-600'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          {isPriorityFilter && (
            <div className="mt-4 flex items-center justify-between rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-left">
              <div>
                <p className="text-sm font-semibold text-red-700">우선 확인 대상 {priorityItems.length}건</p>
                <p className="text-xs text-red-600 mt-0.5">승인 대기 중인 일정 변경·취소 요청입니다.</p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/history')}
                className="text-xs font-medium text-red-700 hover:text-red-800"
              >
                전체 보기
              </button>
            </div>
          )}
        </div>

        {errorMessage && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg p-4 text-left">
            처리 이력을 불러오지 못했습니다: {errorMessage}
          </div>
        )}

        {isUnansweredFilter ? (
          <UnansweredList items={unanswered} onOpen={(sourceId) => navigate(`/messages/source-${sourceId}`)} />
        ) : (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="grid grid-cols-[1.5fr_0.6fr_0.8fr_0.8fr_1fr_0.9fr] gap-3 px-5 py-3 text-xs font-medium text-slate-400 border-b border-slate-100 bg-slate-50/70 text-left">
            <span>메일</span>
            <span>분류</span>
            <span>처리 유형</span>
            <span>상태</span>
            <span>고객사 / 제품</span>
            <span>처리 시간</span>
          </div>

          {isLoading ? (
            <div className="px-5 py-10 text-sm text-gray-500">처리 이력을 불러오는 중입니다.</div>
          ) : visibleItems.length === 0 ? (
            <div className="px-5 py-10 text-sm text-gray-500">
              {isPriorityFilter ? '우선 확인이 필요한 메일이 없습니다.' : '표시할 처리 이력이 없습니다.'}
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {visibleItems.map((item) => {
                const status = formatProcessingStatus(item);
                const isPriority = isPriorityItem(item);
                return (
                  <button
                    type="button"
                    key={`${item.source.sourceId}-${item.analysisId || 'none'}`}
                    onClick={() => navigate(`/messages/source-${item.source.sourceId}`)}
                    className={`w-full grid grid-cols-[1.5fr_0.6fr_0.8fr_0.8fr_1fr_0.9fr] gap-3 px-5 py-4 text-left transition-colors ${
                      isPriority ? 'bg-red-50/60 hover:bg-red-50' : 'hover:bg-blue-50/40'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm text-gray-900 font-medium truncate">{formatEmpty(item.source.title)}</p>
                      <p className="text-xs text-gray-500 mt-1 truncate">
                        {formatEmpty(item.source.senderEmail)} → {formatEmpty(item.source.receiverEmails)}
                      </p>
                      {item.rowError && (
                        <p className="text-xs text-red-500 mt-1 truncate">{item.rowError}</p>
                      )}
                    </div>

                    <div>
                      {item.analysisId ? (
                        (() => {
                          const business = getBusinessLabel(item.analysis?.businessType);
                          return (
                            <span className={`inline-flex px-2.5 py-1 text-xs rounded-full border ${business.className}`}>
                              {business.label}
                            </span>
                          );
                        })()
                      ) : (
                        <span className="text-xs text-gray-400">분석 전</span>
                      )}
                    </div>

                    <div>
                      {item.analysisId && isSalesActivity(item) ? (
                        <span className={`inline-flex px-2.5 py-1 text-xs rounded-full border ${getActionClass(item.actionType)}`}>
                          {formatActionType(item.actionType)}
                        </span>
                      ) : (
                        <span className="text-xs text-slate-300">—</span>
                      )}
                    </div>

                    <div>
                      <span className={`inline-flex px-2.5 py-1 text-xs rounded-full border ${getStatusClass(status)}`}>
                        {status}
                      </span>
                    </div>

                    <div className="min-w-0">
                      <p className="text-sm text-gray-700 truncate">{formatEmpty(item.analysis?.customerName)}</p>
                      <p className="text-xs text-gray-500 mt-1 truncate">{formatEmpty(item.analysis?.productName)}</p>
                    </div>

                    <div className="text-sm text-gray-600">
                      {formatDateTime(item.processedAt)}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
        )}
      </div>
    </div>
  );
}

// 고객이 보낸 영업 메일 중 아직 답장하지 않은 대화 (오래 기다린 순)
function UnansweredList({ items, onOpen }) {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
      <div className="grid grid-cols-[1.6fr_1fr_1fr_0.7fr] gap-3 px-5 py-3 text-xs font-medium text-slate-400 border-b border-slate-100 bg-slate-50/70 text-left">
        <span>메일</span>
        <span>고객사</span>
        <span>받은 시각</span>
        <span>대기</span>
      </div>
      {items.length === 0 ? (
        <div className="px-5 py-10 text-sm text-gray-500">답장하지 않은 영업 메일이 없습니다.</div>
      ) : (
        <div className="divide-y divide-gray-100">
          {items.map((item) => (
            <button
              type="button"
              key={item.sourceId}
              onClick={() => onOpen(item.sourceId)}
              className="w-full grid grid-cols-[1.6fr_1fr_1fr_0.7fr] gap-3 px-5 py-4 text-left hover:bg-blue-50/40"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-800 truncate">{formatEmpty(item.title)}</p>
                <p className="text-xs text-slate-500 mt-1 truncate">{formatEmpty(item.senderName || item.senderEmail)}</p>
              </div>
              <p className="text-sm text-gray-700 truncate">{formatEmpty(item.customerName)}</p>
              <p className="text-sm text-gray-600">{formatDateTime(item.receivedAt)}</p>
              <span className={`inline-flex h-fit w-fit px-2.5 py-1 text-xs rounded-full border ${
                item.waitingBusinessDays >= 3
                  ? 'bg-red-50 text-red-700 border-red-200'
                  : 'bg-slate-50 text-slate-600 border-slate-200'
              }`}>
                {item.waitingBusinessDays === 0 ? '오늘' : `${item.waitingBusinessDays}영업일`}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
