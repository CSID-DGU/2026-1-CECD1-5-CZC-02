import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { createAnalysis, createGroupAnalysis, generateReplyDraft, sendReplyDraft, getAnalysesBySource, getAnalysisById, rejectAnalysis, updateAnalysis } from '../api/analyses';
import { getApiErrorMessage } from '../api/errors';
import { getSalesmapRecordsByAnalysis, registerSalesmapRecord } from '../api/salesmapRecords';
import { deleteSource, getSourceById, getSources } from '../api/sources';
import { collectGmailMessages, getIntegrations } from '../api/integrations';
import { getAutoPipelineStatus } from '../api/autoPipeline';
import { startBulkAnalysis } from '../api/analysisJobs';
import { useActivity } from './useActivityFeed';
import { CreateMeetingNoteFromMailButton } from './minutes/CreateMeetingNoteFromMailButton';

const EMPTY_TEXT = '해당 없음';

function formatEmpty(value) {
  if (value === null || value === undefined || value === '' || value === '-') {
    return EMPTY_TEXT;
  }

  return value;
}

function formatSourceType(type) {
  switch (type) {
    case 'EMAIL':
      return 'Gmail';
    case 'JANDI_MESSAGE':
      return 'JANDI';
    case 'MEETING_NOTE':
      return '회의록';
    case 'MANUAL_INPUT':
      return '직접 입력';
    default:
      return formatEmpty(type);
  }
}

function formatSourceStatus(status) {
  switch (status) {
    case 'CREATED':
    case 'COLLECTED':
      return '수집 완료';
    case 'ANALYSIS_REQUESTED':
      return '분석 중';
    case 'ANALYZED':
      return '분석 완료';
    case 'PENDING':
      return '분석 대기';
    case 'FAILED':
      return '분석 실패';
    default:
      return formatEmpty(status);
  }
}

function formatAnalysisStatus(status) {
  switch (status) {
    case 'REQUESTED':
      return '분석 요청';
    case 'ANALYZING':
      return '분석 중';
    case 'ANALYZED':
      return '승인 대기';
    case 'APPROVED':
      return '등록됨';
    case 'DELETED':
      return '삭제됨';
    case 'REJECTED':
      return '반려';
    case 'FAILED':
      return '분석 실패';
    default:
      return formatEmpty(status);
  }
}

function formatActionType(actionType) {
  switch (actionType) {
    case 'CREATE':
      return '일정 생성';
    case 'UPDATE':
      return '일정 변경';
    case 'CANCEL':
      return '일정 취소';
    case 'CONFIRM':
      return '일정 확인';
    case 'UNKNOWN':
      return '확인 필요';
    default:
      return '확인 필요';
  }
}

function getActionTypeClass(actionType) {
  switch (actionType) {
    case 'CREATE':
      return 'bg-blue-100 text-blue-700 border-blue-200';
    case 'UPDATE':
      return 'bg-amber-100 text-amber-700 border-amber-200';
    case 'CANCEL':
      return 'bg-red-100 text-red-700 border-red-200';
    case 'CONFIRM':
      return 'bg-green-100 text-green-700 border-green-200';
    default:
      return 'bg-gray-100 text-gray-700 border-gray-200';
  }
}

function getDisplayActionType(analysis) {
  if (analysis?.businessType === 'NON_BUSINESS') {
    return 'UNKNOWN';
  }

  return analysis?.actionType || 'UNKNOWN';
}

function getDisplayAnalysisValue(analysis, field) {
  if (analysis?.businessType === 'NON_BUSINESS') {
    return EMPTY_TEXT;
  }

  return analysis?.[field];
}

function getDisplayAmount(analysis) {
  if (analysis?.businessType === 'NON_BUSINESS') {
    return EMPTY_TEXT;
  }

  return formatMoney(analysis?.amount);
}

function formatBusinessType(type) {
  switch (type) {
    case 'SALES_ACTIVITY':
      return '영업 메일';
    case 'NON_BUSINESS':
      return '업무 외 메일';
    case 'UNKNOWN':
      return '확인 필요';
    default:
      return '확인 필요';
  }
}

function getBusinessTypeClass(type) {
  switch (type) {
    case 'SALES_ACTIVITY':
      return 'bg-emerald-100 text-emerald-700 border-emerald-200';
    case 'NON_BUSINESS':
      return 'bg-gray-100 text-gray-600 border-gray-200';
    default:
      return 'bg-yellow-100 text-yellow-700 border-yellow-200';
  }
}

function formatBusinessScore(score) {
  if (score === null || score === undefined || score === '') {
    return EMPTY_TEXT;
  }

  return `${Math.round(Number(score) * 100)}%`;
}

function getAnalysisStatusClass(status) {
  switch (status) {
    case 'ANALYZED':
      return 'bg-yellow-100 text-yellow-700 border-yellow-200';
    case 'APPROVED':
      return 'bg-green-100 text-green-700 border-green-200';
    case 'DELETED':
      return 'bg-gray-200 text-gray-700 border-gray-300';
    case 'FAILED':
      return 'bg-red-100 text-red-700 border-red-200';
    default:
      return 'bg-gray-100 text-gray-700 border-gray-200';
  }
}

function formatSalesmapStatus(status) {
  switch (status) {
    case 'REGISTERED':
      return '등록 완료';
    case 'REQUESTED':
      return '등록 요청';
    case 'FAILED':
      return '등록 실패';
    case 'CANCELED':
      return '취소';
    default:
      return formatEmpty(status);
  }
}

function formatRegisterButtonLabel(actionType) {
  switch (actionType) {
    case 'CANCEL':
      return '등록된 일정 삭제';
    case 'UPDATE':
      return '등록된 일정 변경';
    case 'CREATE':
      return '일정 등록';
    default:
      return 'Salesmap 등록';
  }
}

function formatRegisteringLabel(actionType) {
  switch (actionType) {
    case 'CANCEL':
      return '삭제 중...';
    case 'UPDATE':
      return '변경 중...';
    case 'CREATE':
      return '등록 중...';
    default:
      return '처리 중...';
  }
}

function formatRegisterSuccessMessage(actionType) {
  switch (actionType) {
    case 'CANCEL':
      return '등록된 일정이 삭제되었습니다.';
    case 'UPDATE':
      return '등록된 일정이 변경되었습니다.';
    case 'CREATE':
      return '일정 등록이 완료되었습니다.';
    default:
      return 'Salesmap 반영이 완료되었습니다.';
  }
}

function formatSalesmapResultTitle(actionType) {
  switch (actionType) {
    case 'CANCEL':
      return '일정 삭제 결과';
    case 'UPDATE':
      return '일정 변경 결과';
    case 'CREATE':
      return '일정 등록 결과';
    default:
      return 'Salesmap 반영 결과';
  }
}

function formatScheduleConflictType(type) {
  switch (type) {
    case 'DUPLICATE_SCHEDULE':
      return '이미 같은 일정이 등록되어 있습니다.';
    case 'SAME_TIME_SCHEDULE':
      return '같은 시간대에 다른 일정이 있습니다.';
    case 'NEARBY_SCHEDULE':
      return '등록하려는 일정 전후 3시간 이내에 다른 일정이 있습니다.';
    default:
      return '일정 충돌이 감지되었습니다.';
  }
}

function formatConflictDateTime(value) {
  if (!value) {
    return EMPTY_TEXT;
  }

  return String(value).replace('T', ' ');
}

// 글 안의 "2026-12-04T00:37:36" 같은 시각을 "2026-12-04 00:37"로 바꾼다. 저장된 값은 그대로 두고 보여 줄 때만.
function formatIsoDateTimes(value) {
  if (typeof value !== 'string') {
    return value;
  }

  return value.replace(/(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?/g, '$1 $2');
}

// 예전에 저장된 판단 근거에는 내부 문구("Created scheduleId=5")가 붙어 있어 화면 말로 바꿔 보여 준다.
const LEGACY_SCHEDULE_NOTES = {
  Created: '일정을 등록했습니다',
  Updated: '등록된 일정을 변경했습니다',
  Canceled: '등록된 일정을 취소했습니다',
};

function formatActionReason(value) {
  if (typeof value !== 'string') {
    return value;
  }

  return value.replace(/\b(Created|Updated|Canceled) scheduleId=\d+/g, (_, kind) => LEGACY_SCHEDULE_NOTES[kind]);
}

// 목록에 붙이는 분석 결과 표시. 분석 전이거나 실패·거절한 분석이면 붙이지 않는다.
const LIST_ANALYSIS_BADGES = {
  SALES_ACTIVITY: { label: '영업', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  NON_BUSINESS: { label: '업무 외', className: 'bg-gray-100 text-gray-600 border-gray-200' },
  UNKNOWN: { label: '확인 필요', className: 'bg-yellow-50 text-yellow-700 border-yellow-200' },
};

function ListAnalysisBadge({ item }) {
  if (item.direction === 'SENT' || !item.analysisBusinessType || !['ANALYZED', 'APPROVED'].includes(item.analysisStatus)) {
    return null;
  }

  const badge = LIST_ANALYSIS_BADGES[item.analysisBusinessType] || LIST_ANALYSIS_BADGES.UNKNOWN;
  return (
    <span className={`whitespace-nowrap text-[11px] font-medium px-1.5 py-0.5 rounded-full border ${badge.className}`}>
      {badge.label}
    </span>
  );
}

function formatScheduleConflictMessage(conflict) {
  if (!conflict) {
    return '등록 전 일정 충돌을 확인해야 합니다.';
  }

  const candidate = conflict.newSchedule;
  const conflictItems = Array.isArray(conflict.conflicts) ? conflict.conflicts : [];
  const candidateText = candidate
    ? `등록 예정: ${formatEmpty(candidate.title)} / ${formatConflictDateTime(candidate.scheduleDateTime)}`
    : '';
  const existingText = conflictItems
    .slice(0, 3)
    .map((item) => `기존 일정: ${formatEmpty(item.title)} / ${formatConflictDateTime(item.scheduleDateTime)}`)
    .join('\n');

  return [formatScheduleConflictType(conflict.type), candidateText, existingText]
    .filter(Boolean)
    .join('\n');
}

function getSalesmapResultClass(actionType) {
  switch (actionType) {
    case 'CANCEL':
      return 'border-red-100 bg-red-50';
    case 'UPDATE':
      return 'border-amber-100 bg-amber-50';
    case 'CREATE':
      return 'border-green-100 bg-green-50';
    default:
      return 'border-gray-200 bg-gray-50';
  }
}

function formatMoney(value) {
  if (value === null || value === undefined || value === '' || value === '-') {
    return EMPTY_TEXT;
  }

  return `${Number(value).toLocaleString('ko-KR')}원`;
}
function latestAnalysisOnly(analyses) {
  if (!Array.isArray(analyses) || analyses.length === 0) {
    return [];
  }

  const latest = [...analyses].sort((left, right) => {
    const leftId = Number(left.analysisId || 0);
    const rightId = Number(right.analysisId || 0);
    return rightId - leftId;
  })[0];

  return latest ? [latest] : [];
}

function toAnalysisForm(analysis) {
  return {
    summary: analysis.summary || '',
    followUpAction: analysis.followUpAction || '',
    scheduleText: analysis.scheduleText || '',
    attendees: analysis.attendees || '',
    customerName: analysis.customerName || '',
    contactName: analysis.contactName || '',
    productName: analysis.productName || '',
    amount: analysis.amount ?? '',
    actionType: analysis.actionType || 'UNKNOWN',
    actionReason: formatActionReason(analysis.actionReason || ''),
    targetScheduleTitle: analysis.targetScheduleTitle || '',
    businessType: analysis.businessType || 'UNKNOWN',
  };
}

// 어떤 엔진이 분석했는지 표시 (규칙 / 로컬 LLM / OpenAI)
function formatAnalysisEngine(analysis) {
  const model = analysis?.llmModel ? ` (${analysis.llmModel})` : '';
  switch (analysis?.llmProvider) {
    case 'openai': return `OpenAI${model}`;
    case 'ollama': return `로컬 AI${model}`;
    case 'mock': return '가짜 응답(mock 모드)';
    case 'rule': return analysis?.llmFallbackReason ? '정해진 기준으로 분석 (AI 응답 없음)' : '정해진 기준으로 분석';
    default: return EMPTY_TEXT;
  }
}

const SOURCE_PAGE_SIZE = 30;

function formatMailDate(value) {
  return value ? `${value.slice(5, 10).replace('-', '/')} ${value.slice(11, 16)}` : '';
}

export function MessageView() {
  const { source } = useParams();
  const navigate = useNavigate();
  const [backendSources, setBackendSources] = useState([]);
  const [isAutoMode, setIsAutoMode] = useState(false);
  const [sourceListMessage, setSourceListMessage] = useState('메일 조회 중');
  const [isSyncingGmail, setIsSyncingGmail] = useState(false);
  const [selectedSourceDetail, setSelectedSourceDetail] = useState(null);
  const [sourceAnalyses, setSourceAnalyses] = useState([]);
  const [sourceDetailMessage, setSourceDetailMessage] = useState('');
  const [analysisActionMessage, setAnalysisActionMessage] = useState('');
  const [analyzingSourceId, setAnalyzingSourceId] = useState(null);
  const [isDeletingSource, setIsDeletingSource] = useState(false);
  const [salesmapRecordsByAnalysisId, setSalesmapRecordsByAnalysisId] = useState({});
  const [salesmapActionByAnalysisId, setSalesmapActionByAnalysisId] = useState({});
  const [registeringAnalysisId, setRegisteringAnalysisId] = useState(null);
  const [gmailConnected, setGmailConnected] = useState(null);
  const [hasMoreSources, setHasMoreSources] = useState(false);
  const loadedPages = useRef(1);
  const sourceItemRefs = useRef({});
  const { job: analysisJob, dataVersion, refresh: refreshActivity } = useActivity();
  const isBulkAnalyzing = Boolean(analysisJob?.running);

  const selectedSourceId = source?.startsWith('source-')
    ? Number(source.replace('source-', ''))
    : null;
  // 오래 걸리는 분석·등록이 끝났을 때 다른 메일을 보고 있으면 그 화면을 덮어쓰지 않는다.
  const openSourceId = useRef(selectedSourceId);
  useEffect(() => {
    openSourceId.current = selectedSourceId;
  }, [selectedSourceId]);
  const isAnalyzing = analyzingSourceId !== null;
  const senderHistorySources = selectedSourceDetail?.senderEmail
    ? backendSources
        .filter((item) => (
          item.senderEmail === selectedSourceDetail.senderEmail
          && item.sourceId !== selectedSourceDetail.sourceId
        ))
        .slice(0, 5)
    : [];

  const formatDetailedError = (error) => getApiErrorMessage(error);

  const fetchSources = useCallback(async () => {
    try {
      const pages = await Promise.all(Array.from({ length: loadedPages.current }, (_, page) => getSources({ page, size: SOURCE_PAGE_SIZE })));
      const sources = [...new Map(pages.flat().map((item) => [item.sourceId, item])).values()];
      setBackendSources(sources);
      setHasMoreSources(pages.at(-1).length === SOURCE_PAGE_SIZE);
      setSourceListMessage(`${sources.length}건 확인됨`);
      return sources;
    } catch (error) {
      console.error('Failed to fetch sources:', {
        status: error.response?.status,
        message: error.response?.data?.message,
        data: error.response?.data?.data,
        responseBody: error.response?.data,
        rawError: error,
      });
      setSourceListMessage(getApiErrorMessage(error));
      return [];
    }
  }, []);

  useEffect(() => {
    fetchSources();
  }, [fetchSources]);

  const handleLoadMore = () => {
    loadedPages.current += 1;
    fetchSources();
  };

  useEffect(() => {
    let ignore = false;
    getIntegrations()
      .then((items) => { if (!ignore) setGmailConnected(items.some((item) => item.provider === 'GMAIL' && item.status === 'CONNECTED')); })
      .catch(() => {});
    return () => { ignore = true; };
  }, []);

  // 자동 수집·분석 모드가 켜져 있으면, 서버가 백그라운드로 처리한 새 결과를 주기적으로 가져와 목록을 갱신한다.
  useEffect(() => {
    let ignore = false;

    getAutoPipelineStatus()
      .then((result) => {
        if (!ignore) {
          setIsAutoMode(Boolean(result?.enabled));
        }
      })
      .catch(() => {});

    return () => {
      ignore = true;
    };
  }, []);

  // 서버의 수집·분석 작업이 진척될 때마다 목록과 열어둔 메일의 분석 결과를 다시 불러온다.
  useEffect(() => {
    if (dataVersion === 0) {
      return undefined;
    }

    let ignore = false;
    const reload = async () => {
      await fetchSources();
      if (!selectedSourceId) {
        return;
      }
      try {
        const analyses = await getAnalysesBySource(selectedSourceId);
        if (!ignore && Array.isArray(analyses) && analyses.length > 0) {
          setSourceAnalyses(latestAnalysisOnly(analyses));
        }
      } catch {
        // 다음 갱신 때 다시 시도한다.
      }
    };
    reload();

    return () => {
      ignore = true;
    };
    // selectedSourceId가 바뀔 때는 상세 조회 effect가 따로 불러온다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataVersion, fetchSources]);

  useEffect(() => {
    if (!selectedSourceId || backendSources.length === 0) {
      return;
    }

    const selectedItem = sourceItemRefs.current[selectedSourceId];
    if (selectedItem) {
      selectedItem.scrollIntoView({
        block: 'center',
        behavior: 'smooth',
      });
    }
  }, [backendSources, selectedSourceId]);

  const handleSyncGmail = async () => {
    try {
      setIsSyncingGmail(true);
      setSourceListMessage('Gmail 동기화 중...');

      const result = await collectGmailMessages({
        mode: 'manual',
        recentDays: 30,
        debug: true,
      });

      console.info('Gmail manual sync result:', result);
      await fetchSources();

      const savedCount = result?.savedCount ?? 0;
      const skippedCount = result?.skippedDuplicateCount ?? 0;
      setSourceListMessage(`Gmail 동기화 완료: 새 메일 ${savedCount}건, 중복 ${skippedCount}건`);
    } catch (error) {
      console.error('Failed to sync Gmail messages:', {
        status: error.response?.status,
        message: error.response?.data?.message,
        data: error.response?.data?.data,
        responseBody: error.response?.data,
        rawError: error,
      });
      setSourceListMessage(`Gmail 동기화 실패: ${getApiErrorMessage(error)}`);
    } finally {
      setIsSyncingGmail(false);
    }
  };

  // 분석은 서버 작업으로 돌기 때문에 다른 화면으로 옮겨도 계속되고, 진행률은 상단 표시로 이어진다.
  const handleAnalyzeCollectedSources = async () => {
    try {
      const response = await startBulkAnalysis();
      setSourceListMessage(response.message);
      refreshActivity();
    } catch (error) {
      setSourceListMessage(`AI 분석 시작 실패: ${getApiErrorMessage(error)}`);
    }
  };

  useEffect(() => {
    if (!selectedSourceId) {
      setSelectedSourceDetail(null);
      setSourceAnalyses([]);
      setSourceDetailMessage('');
      return;
    }

    let ignore = false;
    const fetchSourceDetail = async () => {
      try {
        setSourceDetailMessage('메일 상세 조회 중');
        const [sourceDetail, analyses] = await Promise.all([
          getSourceById(selectedSourceId),
          getAnalysesBySource(selectedSourceId),
        ]);

        if (ignore) return;
        const latestAnalyses = latestAnalysisOnly(analyses);
        setSelectedSourceDetail(sourceDetail);
        setSourceAnalyses(latestAnalyses);
        setSalesmapRecordsByAnalysisId({});
        setSalesmapActionByAnalysisId({});
        setAnalysisActionMessage('');
        setSourceDetailMessage('');

        // 예전에 일정을 등록·변경·취소한 결과도 메일을 다시 열었을 때 보이게 한다.
        const latestAnalysisId = latestAnalyses[0]?.analysisId;
        if (latestAnalysisId) {
          getSalesmapRecordsByAnalysis(latestAnalysisId)
            .then((records) => {
              if (!ignore && Array.isArray(records) && records.length > 0) {
                setSalesmapRecordsByAnalysisId((prev) => ({ ...prev, [latestAnalysisId]: records }));
              }
            })
            .catch(() => {
              // 등록 결과를 못 불러와도 메일과 분석 결과는 그대로 보여 준다.
            });
        }
      } catch (error) {
        console.error('Failed to fetch source detail or analyses:', {
          sourceId: selectedSourceId,
          status: error.response?.status,
          message: error.response?.data?.message,
          data: error.response?.data?.data,
          responseBody: error.response?.data,
          rawError: error,
        });
        if (ignore) return;
        setSelectedSourceDetail(null);
        setSourceAnalyses([]);
        setSourceDetailMessage(getApiErrorMessage(error));
      }
    };

    fetchSourceDetail();
    return () => { ignore = true; };
  }, [selectedSourceId]);

  const handleSourceClick = (sourceId) => {
    navigate(`/messages/source-${sourceId}`);
  };

  const handleDeleteSource = async (sourceId = selectedSourceId) => {
    if (!sourceId) {
      return;
    }

    const confirmed = window.confirm('선택한 수집 메일을 목록에서 삭제할까요?');
    if (!confirmed) {
      return;
    }

    try {
      setIsDeletingSource(true);
      await deleteSource(sourceId);
      setBackendSources((prev) => prev.filter((item) => item.sourceId !== sourceId));
      setSelectedSourceDetail(null);
      setSourceAnalyses([]);
      setSalesmapRecordsByAnalysisId({});
      setSalesmapActionByAnalysisId({});
      setAnalysisActionMessage('');
      setSourceDetailMessage('');
      await fetchSources();
      setSourceListMessage('수집된 메일이 삭제되었습니다.');
      navigate('/messages/gmail');
    } catch (error) {
      console.error('Failed to delete source:', {
        sourceId,
        status: error.response?.status,
        message: error.response?.data?.message,
        data: error.response?.data?.data,
        responseBody: error.response?.data,
        rawError: error,
      });
      setAnalysisActionMessage(`메일 삭제 실패: ${formatDetailedError(error)}`);
    } finally {
      setIsDeletingSource(false);
    }
  };

  const handleCreateAnalysis = async () => {
    if (!selectedSourceId || !selectedSourceDetail) {
      return;
    }

    const sourceId = selectedSourceId;
    const isGroupAnalysis = Boolean(selectedSourceDetail.sourceGroupId);
    const payload = isGroupAnalysis
      ? { sourceGroupId: selectedSourceDetail.sourceGroupId, analysisMode: 'ollama' }
      : { sourceId: selectedSourceId, analysisMode: 'ollama' };

    try {
      setAnalyzingSourceId(sourceId);
      setAnalysisActionMessage('');

      console.info('Creating analysis:', {
        endpoint: isGroupAnalysis ? 'POST /api/analysis/group' : 'POST /api/analysis',
        payload,
        selectedSourceId,
        sourceGroupId: selectedSourceDetail.sourceGroupId || null,
        externalGroupId: selectedSourceDetail.externalGroupId || null,
      });

      const createdAnalysis = isGroupAnalysis
        ? await createGroupAnalysis(payload)
        : await createAnalysis(payload);

      fetchSources();
      if (openSourceId.current !== sourceId) return;
      setSourceAnalyses([createdAnalysis]);
      setSalesmapRecordsByAnalysisId({});
      setSalesmapActionByAnalysisId({});
      setAnalysisActionMessage('AI 분석이 완료되었습니다.');
    } catch (error) {
      console.error('Failed to create analysis:', {
        sourceId: selectedSourceId,
        sourceGroupId: selectedSourceDetail.sourceGroupId || null,
        endpoint: selectedSourceDetail.sourceGroupId ? 'POST /api/analysis/group' : 'POST /api/analysis',
        status: error.response?.status,
        message: error.response?.data?.message,
        data: error.response?.data?.data,
        responseBody: error.response?.data,
        rawError: error,
      });
      if (openSourceId.current !== sourceId) return;
      setAnalysisActionMessage(`AI 분석 실패: ${formatDetailedError(error)}`);
    } finally {
      setAnalyzingSourceId(null);
    }
  };

  const handleRegisterSalesmap = async (analysisId) => {
    const sourceId = selectedSourceId;
    const currentAnalysis = sourceAnalyses.find((analysis) => analysis.analysisId === analysisId);
    const actionType = currentAnalysis?.actionType;

    const completeRegistration = async (force = false) => {
      await registerSalesmapRecord({ analysisId, force });
      const records = await getSalesmapRecordsByAnalysis(analysisId);
      const updatedAnalysis = await getAnalysisById(analysisId);

      if (openSourceId.current === sourceId) setSourceAnalyses([updatedAnalysis]);
      setSalesmapRecordsByAnalysisId((prev) => ({ ...prev, [analysisId]: records }));
      setSalesmapActionByAnalysisId((prev) => ({
        ...prev,
        [analysisId]: formatRegisterSuccessMessage(actionType),
      }));
    };

    try {
      setRegisteringAnalysisId(analysisId);
      setSalesmapActionByAnalysisId((prev) => ({ ...prev, [analysisId]: '' }));

      await completeRegistration(false);
    } catch (error) {
      console.error('Failed to register salesmap record:', {
        analysisId,
        status: error.response?.status,
        message: error.response?.data?.message,
        data: error.response?.data?.data,
        responseBody: error.response?.data,
        rawError: error,
      });

      if (error.response?.status === 409) {
        const conflict = error.response?.data?.data;
        const conflictMessage = formatScheduleConflictMessage(conflict);

        if (conflict?.type !== 'DUPLICATE_SCHEDULE') {
          const confirmed = window.confirm(`${conflictMessage}\n\n그래도 등록할까요?`);
          if (confirmed) {
            try {
              await completeRegistration(true);
              return;
            } catch (retryError) {
              console.error('Failed to force register salesmap record:', {
                analysisId,
                status: retryError.response?.status,
                message: retryError.response?.data?.message,
                data: retryError.response?.data?.data,
                responseBody: retryError.response?.data,
                rawError: retryError,
              });
              setSalesmapActionByAnalysisId((prev) => ({
                ...prev,
                [analysisId]: `${formatRegisterButtonLabel(actionType)} 실패: ${formatDetailedError(retryError)}`,
              }));
              return;
            }
          }

          setSalesmapActionByAnalysisId((prev) => ({
            ...prev,
            [analysisId]: '일정 충돌 확인 후 등록을 취소했습니다.',
          }));
          return;
        }

        setSalesmapActionByAnalysisId((prev) => ({
          ...prev,
          [analysisId]: `${formatRegisterButtonLabel(actionType)} 실패: ${conflictMessage}`,
        }));
        return;
      }

      setSalesmapActionByAnalysisId((prev) => ({
        ...prev,
        [analysisId]: `${formatRegisterButtonLabel(actionType)} 실패: ${formatDetailedError(error)}`,
      }));
    } finally {
      setRegisteringAnalysisId(null);
    }
  };

  const handleRejectAnalysis = async (analysisId) => {
    if (!window.confirm('이 분석 결과를 거절할까요? 거절한 결과는 딜 파이프라인과 고객 타임라인에서 빠집니다.')) {
      return;
    }
    try {
      const sourceId = selectedSourceId;
      const rejected = await rejectAnalysis(analysisId);
      fetchSources();
      if (openSourceId.current !== sourceId) return;
      setSourceAnalyses([rejected]);
      setAnalysisActionMessage('AI 분석 결과를 거절했습니다.');
    } catch (error) {
      console.error('Failed to reject analysis:', error);
      setAnalysisActionMessage(`AI 분석 결과 거절 실패: ${formatDetailedError(error)}`);
    }
  };

  const handleUpdateAnalysis = async (analysisId, payload) => {
    try {
      const sourceId = selectedSourceId;
      const updatedAnalysis = await updateAnalysis(analysisId, payload);
      fetchSources();
      if (openSourceId.current !== sourceId) return;
      setSourceAnalyses([updatedAnalysis]);
      setAnalysisActionMessage('수정한 AI 분석 결과가 저장되었습니다.');
    } catch (error) {
      console.error('Failed to update analysis:', {
        analysisId,
        status: error.response?.status,
        message: error.response?.data?.message,
        data: error.response?.data?.data,
        responseBody: error.response?.data,
        rawError: error,
      });
      setAnalysisActionMessage(`AI 분석 결과 수정 실패: ${formatDetailedError(error)}`);
      throw error;
    }
  };

  return (
    <div className="p-6 h-full w-full min-w-0 overflow-hidden grid grid-cols-1 lg:grid-cols-[minmax(0,3fr)_minmax(380px,2fr)] gap-5">
      <div className="min-w-0 space-y-4 overflow-auto">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-800" style={{ fontFamily: 'var(--display)' }}>수집된 메일</h3>
              {isAutoMode && (
                <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-sky-500/10 to-indigo-500/10 px-2 py-0.5 text-[11px] font-semibold text-blue-600">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-blue-500" /> 자동 처리 켜짐
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400">
                {isBulkAnalyzing
                  ? `${analysisJob.trigger === 'AUTO' ? '자동 ' : ''}AI 분석 중... ${analysisJob.done}/${analysisJob.total}`
                  : sourceListMessage}
              </span>
              <button
                onClick={handleSyncGmail}
                disabled={isSyncingGmail}
                className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:text-blue-600 disabled:opacity-50"
              >
                {isSyncingGmail ? '동기화 중...' : 'Gmail 새로고침'}
              </button>
              <button
                onClick={handleAnalyzeCollectedSources}
                disabled={isBulkAnalyzing || isSyncingGmail || backendSources.length === 0}
                className="px-2.5 py-1 text-xs rounded-lg bg-gradient-to-r from-sky-500 to-indigo-500 text-white font-semibold shadow-sm hover:from-sky-600 hover:to-indigo-600 disabled:opacity-50"
              >
                {isBulkAnalyzing ? '분석 중...' : '수집 메일 AI 분석'}
              </button>
            </div>
          </div>

          {backendSources.length > 0 ? (
            <div className="space-y-2 max-h-[max(24rem,calc(100vh-24rem))] overflow-y-auto">
              {backendSources.map((item) => (
                <button
                  key={item.sourceId}
                  ref={(element) => {
                    if (element) {
                      sourceItemRefs.current[item.sourceId] = element;
                    }
                  }}
                  onClick={() => handleSourceClick(item.sourceId)}
                  className={`w-full text-left border rounded-md p-3 transition-colors ${
                    selectedSourceId === item.sourceId
                      ? 'border-blue-400 bg-blue-50'
                      : item.direction === 'SENT'
                        ? 'border-slate-100 bg-slate-50 opacity-55 hover:opacity-100 hover:border-slate-200'
                        : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm text-gray-800 truncate">{item.title}</p>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <ListAnalysisBadge item={item} />
                      <span
                        className={`whitespace-nowrap text-[11px] font-medium px-1.5 py-0.5 rounded-full border ${
                          item.direction === 'SENT'
                            ? 'bg-slate-100 text-slate-500 border-slate-200'
                            : 'bg-teal-50 text-teal-700 border-teal-200'
                        }`}
                      >
                        {item.direction === 'SENT' ? '보낸' : '받은'}
                      </span>
                      <span className="whitespace-nowrap text-xs text-gray-500">{formatMailDate(item.sentAt || item.createdAt)}</span>
                    </div>
                  </div>
                  <p className="text-xs text-gray-500 mt-1 line-clamp-2 break-words">
                    {item.senderEmail ? `${item.senderEmail} - ` : ''}
                    {item.content}
                  </p>
                </button>
              ))}
              {hasMoreSources && (
                <button type="button" onClick={handleLoadMore} className="w-full rounded-md border border-slate-200 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50">
                  이전 메일 더 보기
                </button>
              )}
            </div>
          ) : (
            <p className="text-xs leading-5 text-gray-500">
              아직 수집된 메일이 없습니다.{' '}
              {gmailConnected === false
                ? <>Gmail이 연결되어 있지 않아요. <Link to="/settings" className="font-semibold text-blue-600 hover:underline">설정에서 Gmail 연결하기 →</Link></>
                : '"Gmail 새로고침"을 누르면 최근 30일 메일을 가져와요.'}
            </p>
          )}

          {selectedSourceDetail?.senderEmail && senderHistorySources.length > 0 && (
            <div className="mt-4 pt-3 border-t border-gray-100">
              <h4 className="text-xs text-gray-600 mb-2">이 발신자의 최근 메일</h4>
              <div className="space-y-1.5">
                {senderHistorySources.map((item) => (
                  <button
                    key={item.sourceId}
                    onClick={() => handleSourceClick(item.sourceId)}
                    className="w-full text-left text-xs text-gray-500 hover:text-blue-600 truncate"
                    title={item.title}
                  >
                    {item.title}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {!selectedSourceId && (
          <div className="bg-white border border-gray-200 rounded-lg p-4 shadow-sm">
            <h3 className="text-sm text-gray-700 mb-2">메일 선택</h3>
            <p className="text-sm text-gray-500">
              왼쪽 목록에서 수집된 메일을 선택하면 오른쪽에서 상세 내용과 AI 분석 결과를 확인할 수 있습니다.
            </p>
          </div>
        )}
      </div>

      <div className="w-full max-w-full bg-white border border-slate-200 rounded-2xl shadow-sm flex flex-col min-w-0 overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4">
          <h3 className="text-sm font-bold text-slate-800" style={{ fontFamily: 'var(--display)' }}>메일 상세 및 AI 분석</h3>
        </div>

        <div className="flex-1 overflow-auto p-5 space-y-4">
          {sourceDetailMessage && (
            <p className="text-sm text-gray-500">{sourceDetailMessage}</p>
          )}

          {!selectedSourceId && (
            <div className="flex min-h-80 items-center justify-center text-gray-400 text-sm text-center">
              메일을 선택하면 상세 정보와 분석 결과가 표시됩니다.
            </div>
          )}

          {selectedSourceDetail && (
            <>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 min-w-0">
                <div className="flex items-center justify-between mb-2 gap-2">
                  <span className="text-xs text-slate-500">{formatSourceType(selectedSourceDetail.sourceType)}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-500">{formatSourceStatus(selectedSourceDetail.status)}</span>
                    {selectedSourceDetail.sourceType === 'EMAIL' && (
                      <CreateMeetingNoteFromMailButton sourceId={selectedSourceDetail.sourceId} />
                    )}
                    <button
                      onClick={() => handleDeleteSource(selectedSourceDetail.sourceId)}
                      disabled={isDeletingSource}
                      className="px-2 py-0.5 text-xs border border-red-200 text-red-600 rounded hover:bg-red-50 disabled:bg-gray-100 disabled:text-gray-400"
                    >
                      {isDeletingSource ? '삭제 중...' : '삭제'}
                    </button>
                  </div>
                </div>
                <h4 className="text-sm text-gray-800 text-left mb-2 break-words">
                  {formatEmpty(selectedSourceDetail.title)}
                </h4>
                <p className="text-xs text-gray-500 mb-2 text-left break-words">
                  {formatEmpty(selectedSourceDetail.senderEmail)} → {formatEmpty(selectedSourceDetail.receiverEmails)}
                </p>
                <p
                  className="text-sm text-gray-700 text-left max-h-80 overflow-y-auto"
                  style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', overflowWrap: 'anywhere' }}
                >
                  {formatEmpty(selectedSourceDetail.content)}
                </p>
              </div>

              {selectedSourceDetail.direction === 'SENT' ? (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 min-w-0 text-center">
                  <p className="text-sm text-slate-500 leading-relaxed">
                    내가 보낸 메일은 AI 분석 대상이 아닙니다.
                    <br />
                    <span className="text-xs text-slate-400">
                      받은 메일만 분석하며, 이 답장은 해당 고객 타임라인에 소통 기록으로 남습니다.
                    </span>
                  </p>
                </div>
              ) : (
              <div className="bg-gradient-to-br from-blue-50 to-violet-50/40 border border-blue-100 rounded-xl p-3 min-w-0">
                <div className="flex items-center justify-between gap-3 mb-3">
                  <h4 className="text-sm font-bold text-blue-700" style={{ fontFamily: 'var(--display)' }}>AI 분석 결과</h4>
                  <button
                    onClick={handleCreateAnalysis}
                    disabled={isAnalyzing}
                    className="px-3 py-1 text-xs rounded-lg bg-gradient-to-r from-sky-500 to-indigo-500 text-white font-semibold shadow-sm hover:from-sky-600 hover:to-indigo-600 disabled:opacity-50 shrink-0"
                  >
                    {!isAnalyzing ? 'AI 분석 실행' : analyzingSourceId === selectedSourceId ? '분석 중...' : '다른 메일 분석 중...'}
                  </button>
                </div>

                {analysisActionMessage && (
                  <p
                    className="text-xs text-gray-700 mb-2 text-left"
                    style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', overflowWrap: 'anywhere' }}
                  >
                    {analysisActionMessage}
                  </p>
                )}

                {sourceAnalyses.length === 0 ? (
                  <p className="text-sm text-gray-600 text-left">아직 분석 결과가 없습니다.</p>
                ) : (
                  <div className="space-y-3">
                    {sourceAnalyses.map((analysis) => (
                      <AnalysisCard
                        key={analysis.analysisId}
                        analysis={analysis}
                        records={salesmapRecordsByAnalysisId[analysis.analysisId] || []}
                        actionMessage={salesmapActionByAnalysisId[analysis.analysisId]}
                        isRegistering={registeringAnalysisId === analysis.analysisId}
                        onRegister={() => handleRegisterSalesmap(analysis.analysisId)}
                        onSave={(payload) => handleUpdateAnalysis(analysis.analysisId, payload)}
                        onReject={() => handleRejectAnalysis(analysis.analysisId)}
                        onDeleteSource={() => handleDeleteSource(selectedSourceId)}
                        isDeletingSource={isDeletingSource}
                      />
                    ))}
                  </div>
                )}
              </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// 분석 번호만 쓰면 다른 계정이나 새 DB의 같은 번호 메일에 예전 초안이 붙는다.
function replyDraftKey(analysis) {
  return `salesmap:replyDraft:${analysis.analysisId}:${String(analysis.createdAt).slice(0, 16)}`;
}

function AnalysisCard({ analysis, records, actionMessage, isRegistering, onRegister, onSave, onReject, onDeleteSource, isDeletingSource }) {
  const isClosed = ['APPROVED', 'REJECTED', 'DELETED'].includes(analysis.status);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDrafting, setIsDrafting] = useState(false);
  const [replyDraft, setReplyDraft] = useState(null);
  const [draftMessage, setDraftMessage] = useState('');
  const [draftSubject, setDraftSubject] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [sentInfo, setSentInfo] = useState(null);
  const [form, setForm] = useState(() => toAnalysisForm(analysis));

  useEffect(() => {
    setForm(toAnalysisForm(analysis));
    setIsEditing(false);
    setSentInfo(null);

    // 미리 생성해 둔 답장 초안이 있으면 복원한다.
    // (로컬 상태만 쓰면 다른 메일을 봤다 돌아올 때 초안이 사라져 미리 만들어둘 수 없다)
    try {
      const cached = analysis.analysisId
        ? localStorage.getItem(replyDraftKey(analysis))
        : null;
      if (cached) {
        const parsed = JSON.parse(cached);
        setReplyDraft(parsed);
        setDraftSubject(parsed.subject || '');
        setDraftBody(parsed.body || '');
        setDraftMessage('미리 생성해 둔 답장 초안을 불러왔습니다.');
        return;
      }
    } catch (error) {
      console.error('Failed to restore cached reply draft:', error);
    }

    setReplyDraft(null);
    setDraftMessage('');
    setDraftSubject('');
    setDraftBody('');
  }, [analysis]);

  // 초안 생성/수정 시 localStorage에 저장해 내비게이션에도 유지되게 한다.
  useEffect(() => {
    if (!replyDraft || !analysis.analysisId) {
      return;
    }
    try {
      localStorage.setItem(
        replyDraftKey(analysis),
        JSON.stringify({ subject: draftSubject, body: draftBody })
      );
    } catch (error) {
      console.error('Failed to cache reply draft:', error);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replyDraft, draftSubject, draftBody, analysis.analysisId]);

  const handleChange = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSave = async () => {
    try {
      setIsSaving(true);
      await onSave({
        ...form,
        amount: form.amount === '' ? null : Number(form.amount),
      });
      setIsEditing(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleGenerateReplyDraft = async () => {
    try {
      setIsDrafting(true);
      setDraftMessage('');
      setSentInfo(null);
      const draft = await generateReplyDraft(analysis.analysisId);
      // 생성이 끝나는 즉시 저장한다. 생성 도중(40초) 다른 메일로 이동해 컴포넌트가 사라져도
      // 이 콜백은 계속 실행되므로, setState는 무시돼도 localStorage 저장은 남아 나중에 복원된다.
      try {
        localStorage.setItem(
          replyDraftKey(analysis),
          JSON.stringify({ subject: draft.subject || '', body: draft.body || '' })
        );
      } catch (error) {
        console.error('Failed to cache reply draft:', error);
      }
      setReplyDraft(draft);
      setDraftSubject(draft.subject || '');
      setDraftBody(draft.body || '');
      setDraftMessage('답장 초안이 생성되었습니다. 내용을 다듬고 바로 전송할 수 있어요.');
    } catch (error) {
      console.error('Failed to generate reply draft:', error);
      setDraftMessage(`답장 초안 생성 실패: ${getApiErrorMessage(error)}`);
    } finally {
      setIsDrafting(false);
    }
  };

  const handleCopyReplyDraft = async () => {
    if (!replyDraft) {
      return;
    }

    const text = `${draftSubject}\n\n${draftBody}`;
    try {
      await navigator.clipboard.writeText(text);
      setDraftMessage('답장 초안이 복사되었습니다.');
    } catch (error) {
      console.error('Failed to copy reply draft:', error);
      setDraftMessage('복사에 실패했습니다. 초안 내용을 직접 선택해 복사해주세요.');
    }
  };

  const handleSendReply = async () => {
    if (!draftBody.trim()) {
      setDraftMessage('보낼 본문이 비어 있습니다.');
      return;
    }
    if (!window.confirm(`이 답장을 고객에게 실제로 보낼까요? 보낸 메일은 되돌릴 수 없습니다.\n\n제목: ${draftSubject}`)) {
      return;
    }
    try {
      setIsSending(true);
      setDraftMessage('');
      const result = await sendReplyDraft(analysis.analysisId, {
        subject: draftSubject,
        body: draftBody,
      });
      setSentInfo(result);
      setDraftMessage(`${result.sentTo} 로 답장을 전송했습니다.`);
      // 전송 완료된 초안은 캐시에서 제거 (다시 열어도 재등장하지 않게)
      try {
        localStorage.removeItem(replyDraftKey(analysis));
      } catch (error) {
        console.error('Failed to clear cached reply draft:', error);
      }
    } catch (error) {
      console.error('Failed to send reply:', error);
      setDraftMessage(`답장 전송 실패: ${getApiErrorMessage(error)}`);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-3 min-w-0 shadow-sm">
      <div className="flex items-center justify-between mb-3 gap-2">
        <span className="text-xs text-slate-400">메일 분석</span>
        <div className="flex items-center gap-2">
          <span className={`border rounded-full px-2 py-0.5 text-xs ${getBusinessTypeClass(analysis.businessType)}`}>
            {formatBusinessType(analysis.businessType)}
          </span>
          <span className={`border rounded-full px-2 py-0.5 text-xs ${getActionTypeClass(getDisplayActionType(analysis))}`}>
            {formatActionType(getDisplayActionType(analysis))}
          </span>
          <span className={`border rounded-full px-2 py-0.5 text-xs ${getAnalysisStatusClass(analysis.status)}`}>
            {formatAnalysisStatus(analysis.status)}
          </span>
        </div>
      </div>

      {isEditing ? (
        <div className="space-y-2">
          <div className="mb-2 grid grid-cols-[88px_1fr] gap-2">
            <p className="text-xs text-gray-500">메일 분류</p>
            <select
              value={form.businessType}
              onChange={(event) => handleChange('businessType', event.target.value)}
              className="text-sm border border-gray-300 rounded px-2 py-1 outline-none focus:border-blue-500"
            >
              <option value="SALES_ACTIVITY">영업 메일</option>
              <option value="NON_BUSINESS">비영업 메일</option>
              <option value="UNKNOWN">확인 필요</option>
            </select>
          </div>
          <AnalysisEditField label="분석 요약" value={form.summary} onChange={(value) => handleChange('summary', value)} textarea />
          <AnalysisEditField label="다음 행동" value={form.followUpAction} onChange={(value) => handleChange('followUpAction', value)} />
          <AnalysisEditField label="일정 정보" value={form.scheduleText} onChange={(value) => handleChange('scheduleText', value)} />
          <AnalysisEditField label="참석자" value={form.attendees} onChange={(value) => handleChange('attendees', value)} />
          <AnalysisEditField label="고객사" value={form.customerName} onChange={(value) => handleChange('customerName', value)} />
          <AnalysisEditField label="제품" value={form.productName} onChange={(value) => handleChange('productName', value)} />
          <AnalysisEditField label="금액" value={form.amount} onChange={(value) => handleChange('amount', value)} type="number" />
          <div className="mb-2 grid grid-cols-[88px_1fr] gap-2">
            <p className="text-xs text-gray-500">처리 유형</p>
            <select
              value={form.actionType}
              onChange={(event) => handleChange('actionType', event.target.value)}
              className="text-sm border border-gray-300 rounded px-2 py-1 outline-none focus:border-blue-500"
            >
              <option value="CREATE">일정 생성</option>
              <option value="UPDATE">일정 변경</option>
              <option value="CANCEL">일정 취소</option>
              <option value="CONFIRM">일정 확인</option>
              <option value="UNKNOWN">확인 필요</option>
            </select>
          </div>
          <AnalysisEditField label="판단 근거" value={form.actionReason} onChange={(value) => handleChange('actionReason', value)} textarea />
          <AnalysisEditField label="대상 일정명" value={form.targetScheduleTitle} onChange={(value) => handleChange('targetScheduleTitle', value)} />
        </div>
      ) : (
        <>
          <AnalysisField label="분석 요약" value={getDisplayAnalysisValue(analysis, 'summary')} strong />
          <AnalysisField label="다음 행동" value={getDisplayAnalysisValue(analysis, 'followUpAction')} />
          <AnalysisField label="일정 정보" value={formatIsoDateTimes(getDisplayAnalysisValue(analysis, 'scheduleText'))} />
          <AnalysisField label="참석자" value={getDisplayAnalysisValue(analysis, 'attendees')} />
          <AnalysisField label="고객사" value={getDisplayAnalysisValue(analysis, 'customerName')} />
          <AnalysisField label="제품" value={getDisplayAnalysisValue(analysis, 'productName')} />
          <AnalysisField label="금액" value={getDisplayAmount(analysis)} alreadyFormatted />
          <AnalysisField label="메일 분류" value={`${formatBusinessType(analysis.businessType)} (${formatBusinessScore(analysis.businessRelevanceScore)})`} alreadyFormatted />
          <AnalysisField label="분류 근거" value={analysis.businessReason} />
          <AnalysisField label="처리 유형" value={formatActionType(getDisplayActionType(analysis))} alreadyFormatted />
          <AnalysisField label="판단 근거" value={formatActionReason(getDisplayAnalysisValue(analysis, 'actionReason'))} />
          <AnalysisField label="대상 일정명" value={getDisplayAnalysisValue(analysis, 'targetScheduleTitle')} />
          <AnalysisField label="분석 엔진" value={formatAnalysisEngine(analysis)} alreadyFormatted />
        </>
      )}

      <div className="mt-3 pt-3 border-t border-blue-50">
        {isEditing ? (
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={handleSave}
              disabled={isSaving}
              className="px-3 py-1.5 text-xs bg-blue-500 hover:bg-blue-600 disabled:bg-blue-300 text-white rounded"
            >
              {isSaving ? '저장 중...' : '수정 저장'}
            </button>
            <button
              onClick={() => {
                setForm(toAnalysisForm(analysis));
                setIsEditing(false);
              }}
              disabled={isSaving}
              className="px-3 py-1.5 text-xs border border-gray-300 text-gray-700 rounded hover:bg-gray-50"
            >
              취소
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => setIsEditing(true)}
              disabled={isClosed}
              className="px-3 py-1.5 text-xs border border-gray-300 text-gray-700 rounded hover:bg-gray-50 disabled:bg-gray-100 disabled:text-gray-400"
            >
              수정
            </button>
            {analysis.businessType === 'NON_BUSINESS' ? (
              <button
                onClick={onDeleteSource}
                disabled={isDeletingSource}
                className="px-3 py-1.5 text-xs bg-red-500 hover:bg-red-600 disabled:bg-red-300 text-white rounded"
              >
                {isDeletingSource ? '삭제 중...' : '메일 삭제'}
              </button>
            ) : (
              <button
                onClick={onRegister}
                disabled={isRegistering || isClosed}
                className="px-3 py-1.5 text-xs bg-blue-500 hover:bg-blue-600 disabled:bg-blue-300 text-white rounded"
              >
                {isRegistering ? formatRegisteringLabel(analysis.actionType) : formatRegisterButtonLabel(analysis.actionType)}
              </button>
            )}
          </div>
        )}

        {!isEditing && !isClosed && (
          <button
            onClick={onReject}
            className="mt-2 w-full px-3 py-1.5 text-xs text-slate-500 hover:text-red-600 hover:bg-red-50 rounded"
          >
            분석 결과가 틀렸어요 (거절)
          </button>
        )}

        {!isEditing && analysis.businessType !== 'NON_BUSINESS' && (
          <div className="mt-2">
            <button
              onClick={handleGenerateReplyDraft}
              disabled={isDrafting}
              className="w-full px-3 py-1.5 text-xs border border-blue-200 text-blue-700 rounded hover:bg-blue-50 disabled:bg-gray-100 disabled:text-gray-400"
            >
              {isDrafting ? '답장 초안 생성 중...' : '답장 초안 생성'}
            </button>
          </div>
        )}

        {draftMessage && (
          <p className="text-xs text-blue-700 mt-2 text-left">{draftMessage}</p>
        )}

        {replyDraft && (
          <div className="mt-3 overflow-hidden rounded-xl border border-sky-100 bg-gradient-to-br from-sky-50 to-indigo-50/40 p-3.5 text-left shadow-sm">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-bold text-sky-800">
                <span aria-hidden>✉️</span> AI 답장 초안
                <span className="rounded-full bg-white/70 px-1.5 py-0.5 text-[10px] font-medium text-sky-600">
                  수정 후 전송 가능
                </span>
              </p>
              <button
                type="button"
                onClick={handleCopyReplyDraft}
                className="shrink-0 rounded-md border border-sky-200 bg-white px-2 py-1 text-xs text-sky-700 hover:bg-sky-50"
              >
                복사
              </button>
            </div>

            <label className="block text-[11px] font-semibold text-slate-500">제목</label>
            <input
              type="text"
              value={draftSubject}
              onChange={(event) => setDraftSubject(event.target.value)}
              disabled={isSending || Boolean(sentInfo)}
              className="mt-1 w-full rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 text-sm text-gray-900 outline-none focus:border-sky-400 disabled:bg-slate-50 disabled:text-slate-500"
            />

            <label className="mt-2.5 block text-[11px] font-semibold text-slate-500">본문</label>
            <textarea
              value={draftBody}
              onChange={(event) => setDraftBody(event.target.value)}
              disabled={isSending || Boolean(sentInfo)}
              rows={7}
              className="mt-1 w-full resize-y rounded-lg border border-sky-200 bg-white px-2.5 py-2 text-sm leading-6 text-gray-800 outline-none focus:border-sky-400 disabled:bg-slate-50 disabled:text-slate-500"
            />

            {sentInfo ? (
              <div className="mt-2.5 flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
                <span aria-hidden>✅</span> {sentInfo.sentTo} 로 전송 완료
              </div>
            ) : (
              <button
                type="button"
                onClick={handleSendReply}
                disabled={isSending}
                className="mt-2.5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-sky-500 to-indigo-500 px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:from-sky-600 hover:to-indigo-600 disabled:opacity-60"
              >
                {isSending ? '전송 중...' : (
                  <>
                    <span aria-hidden>📮</span> Gmail로 답장 전송
                  </>
                )}
              </button>
            )}
          </div>
        )}

        {actionMessage && (
          <p className="text-xs text-gray-600 mt-2 text-left">{actionMessage}</p>
        )}

        {records.length > 0 && (
          <div className="mt-2 space-y-2">
            {records.map((record) => (
              <div key={record.salesmapRecordId} className={`rounded-lg border p-3 ${getSalesmapResultClass(analysis.actionType)}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="text-left">
                    <p className="text-xs font-semibold text-gray-900">{formatSalesmapResultTitle(analysis.actionType)}</p>
                    <p className="mt-0.5 text-[11px] text-gray-500">처리 번호 #{record.salesmapRecordId}</p>
                  </div>
                  <span className="rounded-full border border-white/70 bg-white px-2 py-0.5 text-xs font-medium text-gray-700">
                    {formatSalesmapStatus(record.status)}
                  </span>
                </div>
                <div className="mt-2 grid gap-1 text-left text-xs text-gray-700">
                  {/* 연습용 연동(mock)이 만든 번호는 내부 값이라 보여 주지 않는다. */}
                  {record.externalRecordId && !String(record.externalRecordId).startsWith('mock-') && (
                    <p>
                      <span className="text-gray-500">Salesmap 기록 번호</span>
                      <span className="ml-2 font-medium break-words">{record.externalRecordId}</span>
                    </p>
                  )}
                  <p>
                    <span className="text-gray-500">처리 시간</span>
                    <span className="ml-2 font-medium">{formatEmpty(formatIsoDateTimes(record.registeredAt))}</span>
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function AnalysisField({ label, value, strong = false, alreadyFormatted = false }) {
  return (
    <div className="mb-2 grid grid-cols-[88px_1fr] gap-2">
      <p className="text-xs text-gray-500">{label}</p>
      <p
        className={`text-sm text-left ${strong ? 'font-medium text-gray-900' : 'text-gray-700'}`}
        style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', overflowWrap: 'anywhere' }}
      >
        {alreadyFormatted ? value : formatEmpty(value)}
      </p>
    </div>
  );
}

function AnalysisEditField({ label, value, onChange, textarea = false, type = 'text' }) {
  return (
    <div className="mb-2 grid grid-cols-[88px_1fr] gap-2">
      <p className="text-xs text-gray-500 pt-1.5">{label}</p>
      {textarea ? (
        <textarea
          value={value}
          onChange={(event) => onChange(event.target.value)}
          rows={3}
          className="text-sm border border-gray-300 rounded px-2 py-1 outline-none focus:border-blue-500 resize-y"
        />
      ) : (
        <input
          type={type}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="text-sm border border-gray-300 rounded px-2 py-1 outline-none focus:border-blue-500"
        />
      )}
    </div>
  );
}
