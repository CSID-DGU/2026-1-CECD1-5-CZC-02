import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { LoginPage } from './components/LoginPage';
import { PasswordChangePage } from './components/PasswordChangePage';
import { AdminPage } from './components/admin/AdminPage';
import { DashboardLayout } from './components/DashboardLayout';
import { SettingsPage } from './components/SettingsPage';
import { MessageView } from './components/MessageView';
import { GmailOAuthCallbackPage } from './components/GmailOAuthCallbackPage';
import { ProcessingHistoryPage } from './components/ProcessingHistoryPage';
import { CustomerTimelinePage } from './components/CustomerTimelinePage';
import { PipelinePage } from './components/PipelinePage';
import { MeetingNotePage } from './components/minutes/MeetingNotePage';
import { MeetingNoteInboxPage } from './components/minutes/MeetingNoteInboxPage';
import { MeetingNoteReviewPage } from './components/minutes/MeetingNoteReviewPage';
import { TasksPage } from './components/tasks/TasksPage';
import { PeoplePage } from './components/identity/PeoplePage';
import { TalentPoolPage } from './components/talent/TalentPoolPage';
import { TalentReviewPage } from './components/talent/TalentReviewPage';
import { TalentMatchPage } from './components/talent/TalentMatchPage';
import { TodayPage } from './components/today/TodayPage';
import { MeetingPreparationPage } from './components/briefing/MeetingPreparationPage';
import { PreparationBriefingPage } from './components/briefing/PreparationBriefingPage';
import { CalendarRegistrationPage } from './components/briefing/CalendarRegistrationPage';

function ProtectedRoute({ children }) {
  const accessToken = localStorage.getItem('accessToken');

  if (!accessToken) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="size-full">
        <Routes>
          <Route path="/" element={<Navigate to={localStorage.getItem('accessToken') ? '/today' : '/login'} replace />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/password" element={
            <ProtectedRoute>
              <PasswordChangePage />
            </ProtectedRoute>
          } />
          <Route path="/admin" element={
            <ProtectedRoute>
              <DashboardLayout>
                <AdminPage />
              </DashboardLayout>
            </ProtectedRoute>
          } />
          <Route path="/today" element={
            <ProtectedRoute>
              <DashboardLayout>
                <TodayPage />
              </DashboardLayout>
            </ProtectedRoute>
          } />
          {/* 예전 주소로 들어와도 같은 화면을 본다 */}
          <Route path="/dashboard" element={<Navigate to="/today" replace />} />
          <Route path="/briefing/today" element={<Navigate to="/today" replace />} />
          <Route path="/briefing/preparation/:taskId" element={
            <ProtectedRoute>
              <DashboardLayout>
                <MeetingPreparationPage />
              </DashboardLayout>
            </ProtectedRoute>
          } />
          <Route path="/briefing/preparation" element={
            <ProtectedRoute>
              <DashboardLayout>
                <PreparationBriefingPage />
              </DashboardLayout>
            </ProtectedRoute>
          } />
          <Route path="/briefing/calendar-registration" element={
            <ProtectedRoute>
              <DashboardLayout>
                <CalendarRegistrationPage />
              </DashboardLayout>
            </ProtectedRoute>
          } />
          <Route path="/messages/:source" element={
            <ProtectedRoute>
              <DashboardLayout>
                <MessageView />
              </DashboardLayout>
            </ProtectedRoute>
          } />
          <Route path="/settings" element={
            <ProtectedRoute>
              <DashboardLayout>
                <SettingsPage />
              </DashboardLayout>
            </ProtectedRoute>
          } />
          <Route path="/history" element={
            <ProtectedRoute>
              <DashboardLayout>
                <ProcessingHistoryPage />
              </DashboardLayout>
            </ProtectedRoute>
          } />
          <Route path="/people" element={
            <ProtectedRoute>
              <DashboardLayout>
                <PeoplePage />
              </DashboardLayout>
            </ProtectedRoute>
          } />
          <Route path="/talents" element={
            <ProtectedRoute>
              <DashboardLayout>
                <TalentPoolPage />
              </DashboardLayout>
            </ProtectedRoute>
          } />
          <Route path="/talents/match" element={
            <ProtectedRoute>
              <DashboardLayout>
                <TalentMatchPage />
              </DashboardLayout>
            </ProtectedRoute>
          } />
          <Route path="/talents/match/:taskId" element={
            <ProtectedRoute>
              <DashboardLayout>
                <TalentMatchPage />
              </DashboardLayout>
            </ProtectedRoute>
          } />
          <Route path="/talents/:profileId" element={
            <ProtectedRoute>
              <DashboardLayout>
                <TalentReviewPage />
              </DashboardLayout>
            </ProtectedRoute>
          } />
          <Route path="/customers" element={
            <ProtectedRoute>
              <DashboardLayout>
                <CustomerTimelinePage />
              </DashboardLayout>
            </ProtectedRoute>
          } />
          <Route path="/pipeline" element={
            <ProtectedRoute>
              <DashboardLayout>
                <PipelinePage />
              </DashboardLayout>
            </ProtectedRoute>
          } />
          <Route path="/meeting-notes" element={
            <ProtectedRoute>
              <DashboardLayout>
                <MeetingNotePage />
              </DashboardLayout>
            </ProtectedRoute>
          } />
          <Route path="/meeting-notes/inbox" element={
            <ProtectedRoute>
              <DashboardLayout>
                <MeetingNoteInboxPage />
              </DashboardLayout>
            </ProtectedRoute>
          } />
          <Route path="/tasks" element={
            <ProtectedRoute>
              <DashboardLayout>
                <TasksPage />
              </DashboardLayout>
            </ProtectedRoute>
          } />
          <Route path="/meeting-notes/:noteId" element={
            <ProtectedRoute>
              <DashboardLayout>
                <MeetingNoteReviewPage />
              </DashboardLayout>
            </ProtectedRoute>
          } />
          <Route path="/settings/gmail/callback" element={
            <ProtectedRoute>
              <DashboardLayout>
                <GmailOAuthCallbackPage />
              </DashboardLayout>
            </ProtectedRoute>
          } />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}
